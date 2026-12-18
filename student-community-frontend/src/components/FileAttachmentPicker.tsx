import { useId, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { MAX_UPLOAD_BYTES, formatByteSize, inferFileFormat } from "../lib/api";

export const ACCEPTED_FILE_EXTENSIONS =
  ".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.csv,.zip,.rar,.png,.jpg,.jpeg,.webp,.gif";

type FileAttachmentPickerProps = {
  selectedFile: File | null;
  onSelectFile: (file: File | null) => void;
  onAutoFill?: (meta: { title: string; fileType: string; size: string }) => void;
  label?: string;
};

function FileAttachmentPicker({
  selectedFile,
  onSelectFile,
  onAutoFill,
  label = "Attach File from Device (PDF, DOCX, PPT, Image, TXT, ZIP · Max 10 MB)",
}: FileAttachmentPickerProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);

  const acceptFile = (file: File | null) => {
    setPickerError(null);
    if (!file) {
      onSelectFile(null);
      return;
    }
    if (file.size === 0) {
      setPickerError("Selected file is empty.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setPickerError("File size must be 10 MB or less.");
      return;
    }
    onSelectFile(file);
    if (onAutoFill) {
      const baseTitle = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim();
      onAutoFill({
        title: baseTitle || file.name,
        fileType: inferFileFormat(file),
        size: formatByteSize(file.size),
      });
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    acceptFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    acceptFile(file);
  };

  const clearSelection = () => {
    setPickerError(null);
    onSelectFile(null);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  return (
    <div style={{ marginBottom: "12px" }}>
      <label className="wp-label" htmlFor={inputId}>
        {label}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ACCEPTED_FILE_EXTENSIONS}
        onChange={handleFileChange}
        style={{ display: "none" }}
      />

      <div
        className={`wp-dropzone ${dragActive ? "drag-active" : ""}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
      >
        {selectedFile ? (
          <div
            className="wp-file-pill"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="wp-file-pill-info">
              <span className="wp-badge">{inferFileFormat(selectedFile)}</span>
              <div>
                <strong>{selectedFile.name}</strong>
                <small>{formatByteSize(selectedFile.size)} · Ready to upload</small>
              </div>
            </div>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <button
                type="button"
                className="wp-secondary-btn"
                onClick={() => inputRef.current?.click()}
              >
                Change
              </button>
              <button
                type="button"
                className="wp-secondary-btn"
                onClick={clearSelection}
                aria-label="Remove attached file"
              >
                ✕
              </button>
            </div>
          </div>
        ) : (
          <div className="wp-dropzone-empty">
            <span className="wp-dropzone-icon">📎</span>
            <div>
              <strong>Click to choose a file or drag &amp; drop here</strong>
              <small>PDF, Word (DOCX), PPT, Image, TXT or ZIP up to 10 MB — or paste a link below</small>
            </div>
          </div>
        )}
      </div>

      {pickerError && (
        <small style={{ color: "#ef4444", display: "block", marginTop: "6px", fontWeight: 600 }}>
          {pickerError}
        </small>
      )}
    </div>
  );
}

export default FileAttachmentPicker;
