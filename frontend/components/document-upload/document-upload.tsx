"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  FileImage,
  FileText,
  LoaderCircle,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import styles from "./document-upload.module.css";

type DocumentRecord = {
  id: string;
  creator_id: string;
  file_name: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  created_at: string;
};

type UploadStatus = "Pending" | "Uploading" | "Completed" | "Failed";

type UploadItem = {
  id: string;
  file: File;
  status: UploadStatus;
  error?: string;
};

const BUCKET = "creator-documents";
const MAX_SIZE = 100 * 1024 * 1024;

const ALLOWED_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
];

const ALLOWED_EXTENSIONS = [".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg"];

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isAllowedFile(file: File) {
  const extension = file.name.toLowerCase().slice(file.name.lastIndexOf("."));

  return (
    ALLOWED_EXTENSIONS.includes(extension) &&
    (!file.type || ALLOWED_TYPES.includes(file.type))
  );
}

function safeFileName(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .slice(-150);
}

export default function DocumentUpload() {
  const supabase = createClient();
  const inputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<UploadItem[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data, error: fetchError } = await supabase
      .from("creator_documents")
      .select("*")
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setDocuments((data ?? []) as DocumentRecord[]);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    let active = true;

    supabase
      .from("creator_documents")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (!active) return;

        if (fetchError) {
          setError(fetchError.message);
        } else {
          setDocuments((data ?? []) as DocumentRecord[]);
        }

        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [supabase]);

  const addFiles = (selectedFiles: FileList | File[]) => {
    setNotice("");
    setError("");

    const incoming = Array.from(selectedFiles);
    const accepted: UploadItem[] = [];
    const rejected: string[] = [];

    for (const file of incoming) {
      if (file.size > MAX_SIZE) {
        rejected.push(`${file.name}: exceeds 100 MB.`);
        continue;
      }

      if (!isAllowedFile(file)) {
        rejected.push(`${file.name}: unsupported file type.`);
        continue;
      }

      accepted.push({
        id: crypto.randomUUID(),
        file,
        status: "Pending",
      });
    }

    setFiles((current) => [...current, ...accepted]);

    if (rejected.length) {
      setError(rejected.join(" "));
    }

    if (accepted.length) {
      setNotice(`${accepted.length} file(s) added.`);
    }
  };

  const removeFile = (id: string) => {
    setFiles((current) => current.filter((item) => item.id !== id));
  };

  const updateFile = (id: string, changes: Partial<UploadItem>) => {
    setFiles((current) =>
      current.map((item) =>
        item.id === id ? { ...item, ...changes } : item
      )
    );
  };

  const startUploads = async () => {
    if (uploading) return;

    setUploading(true);
    setNotice("");
    setError("");

    const pendingFiles = files.filter(
      (item) => item.status === "Pending" || item.status === "Failed"
    );

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      for (const item of pendingFiles) {
        updateFile(item.id, { status: "Uploading", error: undefined });

        const storagePath =
          `${authData.user.id}/${crypto.randomUUID()}-${safeFileName(item.file.name)}`;

        const { error: storageError } = await supabase.storage
          .from(BUCKET)
          .upload(storagePath, item.file, {
            contentType: item.file.type || "application/octet-stream",
            upsert: false,
          });

        if (storageError) {
          updateFile(item.id, {
            status: "Failed",
            error: storageError.message,
          });
          continue;
        }

        const { error: metadataError } = await supabase
          .from("creator_documents")
          .insert({
            creator_id: authData.user.id,
            file_name: item.file.name,
            storage_path: storagePath,
            mime_type: item.file.type || "application/octet-stream",
            file_size: item.file.size,
          });

        if (metadataError) {
          await supabase.storage.from(BUCKET).remove([storagePath]);

          updateFile(item.id, {
            status: "Failed",
            error: metadataError.message,
          });
          continue;
        }

        updateFile(item.id, { status: "Completed" });
      }

      await loadDocuments();

      const failedCount = files.filter(
        (item) => item.status === "Failed"
      ).length;

      setNotice(
        failedCount
          ? "Upload process finished. Some files need another attempt."
          : "Upload process finished. Your documents are saved."
      );
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "An unexpected upload error occurred."
      );
    } finally {
      setUploading(false);
    }
  };

  const downloadDocument = async (document: DocumentRecord) => {
    setError("");
    setNotice("");

    const { data, error: signedUrlError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(document.storage_path, 60);

    if (signedUrlError || !data?.signedUrl) {
      setError(signedUrlError?.message || "Unable to create download link.");
      return;
    }

    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  const deleteDocument = async (document: DocumentRecord) => {
    const confirmed = window.confirm(
      `Delete "${document.file_name}" permanently?`
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove([document.storage_path]);

    if (storageError) {
      setError(storageError.message);
      return;
    }

    const { error: databaseError } = await supabase
      .from("creator_documents")
      .delete()
      .eq("id", document.id);

    if (databaseError) {
      setError(databaseError.message);
      await loadDocuments();
      return;
    }

    setDocuments((current) =>
      current.filter((item) => item.id !== document.id)
    );

    setNotice("Document deleted successfully.");
  };

  const allDone =
    files.length > 0 && files.every((item) => item.status === "Completed");

  return (
    <section className={styles.root}>
      <div className={styles.header}>
        <div>
          <div className={styles.eyebrow}>
            <span className={styles.eyebrowLine} />
            DOCUMENT WORKSPACE
          </div>
        </div>
        <span className={styles.previewTag}>PRIVATE STORAGE</span>
      </div>

      <h2 className={styles.heading}>Upload and manage documents.</h2>

      <p className={styles.intro}>
        Securely upload your creative documents and supporting files.
        Your documents are private and accessible only to your account.
      </p>

      {notice && (
        <div className={styles.notice}>
          <CheckCircle2 size={15} />
          {notice}
        </div>
      )}

      {error && (
        <div className={`${styles.notice} ${styles.error}`}>
          <AlertCircle size={15} />
          {error}
        </div>
      )}

      <div
        className={`${styles.dropzone} ${dragging ? styles.dragging : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          addFiles(event.dataTransfer.files);
        }}
      >
        <div className={styles.uploadIcon}>
          <CloudUpload size={25} />
        </div>

        <p className={styles.dropTitle}>Drop your files here</p>

        <p className={styles.dropText}>
          or{" "}
          <button
            type="button"
            className={styles.textButton}
            onClick={() => inputRef.current?.click()}
          >
            browse files
          </button>{" "}
          from your computer
        </p>

        <input
          ref={inputRef}
          className={styles.hiddenInput}
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
          onChange={(event) => {
            if (event.target.files) addFiles(event.target.files);
            event.target.value = "";
          }}
        />

        <span className={styles.fileHint}>
          PDF, DOC, DOCX, PNG, JPG · Maximum 100 MB per file
        </span>
      </div>

      <div className={styles.listHeading}>
        <div>
          <h3 className={styles.listTitle}>
            Selected files
            <span className={styles.count}>{files.length}</span>
          </h3>
          <p className={styles.listDescription}>
            Files waiting to be uploaded
          </p>
        </div>

        <span className={styles.completion}>
          {allDone ? "ALL UPLOADED" : "UPLOAD STATUS"}
        </span>
      </div>

      {files.length === 0 ? (
        <div className={styles.emptyState}>
          <FileText size={17} />
          No files selected yet.
        </div>
      ) : (
        <div className={styles.fileList}>
          {files.map((item) => (
            <div className={styles.fileCard} key={item.id}>
              <div className={styles.fileIcon}>
                {item.file.type.startsWith("image/") ? (
                  <FileImage size={19} />
                ) : (
                  <FileText size={19} />
                )}
              </div>

              <div className={styles.fileInfo}>
                <div className={styles.fileTitle}>{item.file.name}</div>
                <div className={styles.fileMeta}>
                  {formatSize(item.file.size)}
                  {item.error ? ` · ${item.error}` : ""}
                </div>
              </div>

              <div
                className={`${styles.status} ${
                  item.status === "Completed"
                    ? styles.statusCompleted
                    : item.status === "Failed"
                      ? styles.statusFailed
                      : ""
                }`}
              >
                {item.status === "Uploading" && (
                  <LoaderCircle size={13} />
                )}
                {item.status === "Completed" && (
                  <CheckCircle2 size={13} />
                )}
                {item.status === "Failed" && (
                  <AlertCircle size={13} />
                )}
                {item.status}
              </div>

              <button
                type="button"
                className={styles.removeButton}
                disabled={uploading || item.status === "Uploading"}
                onClick={() => removeFile(item.id)}
                aria-label={`Remove ${item.file.name}`}
                title="Remove file"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className={styles.actions}>
        <button
          type="button"
          className={styles.uploadButton}
          disabled={
            uploading ||
            !files.some(
              (item) =>
                item.status === "Pending" || item.status === "Failed"
            )
          }
          onClick={() => void startUploads()}
        >
          {uploading ? (
            <LoaderCircle size={15} />
          ) : (
            <UploadCloud size={15} />
          )}
          {uploading ? "Uploading..." : "Upload selected files"}
        </button>

        <button
          type="button"
          className={styles.refreshButton}
          disabled={loading}
          onClick={() => void loadDocuments()}
        >
          <RefreshCw size={14} />
          Refresh documents
        </button>
      </div>

      <div className={styles.listHeading}>
        <div>
          <h3 className={styles.listTitle}>Your saved documents</h3>
          <p className={styles.listDescription}>
            Secure files stored in your account
          </p>
        </div>
        <span className={styles.count}>{documents.length}</span>
      </div>

      {loading ? (
        <div className={styles.emptyState}>
          <LoaderCircle size={17} />
          Loading your documents...
        </div>
      ) : documents.length === 0 ? (
        <div className={styles.emptyState}>
          <FileText size={17} />
          You have no saved documents yet.
        </div>
      ) : (
        <div className={styles.fileList}>
          {documents.map((document) => (
            <div className={styles.fileCard} key={document.id}>
              <div className={styles.fileIcon}>
                {document.mime_type.startsWith("image/") ? (
                  <FileImage size={19} />
                ) : (
                  <FileText size={19} />
                )}
              </div>

              <div className={styles.fileInfo}>
                <div className={styles.fileTitle}>
                  {document.file_name}
                </div>
                <div className={styles.fileMeta}>
                  {formatSize(document.file_size)} ·{" "}
                  {new Date(document.created_at).toLocaleDateString()}
                </div>
              </div>

              <button
                type="button"
                className={styles.removeButton}
                onClick={() => void downloadDocument(document)}
                aria-label={`Download ${document.file_name}`}
                title="Download document"
              >
                <Download size={16} />
              </button>

              <button
                type="button"
                className={styles.removeButton}
                onClick={() => void deleteDocument(document)}
                aria-label={`Delete ${document.file_name}`}
                title="Delete document"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      <p className={styles.finePrint}>
        Your files are stored in private Supabase Storage. Access is
        restricted by your authenticated account.
      </p>
    </section>
  );
}

