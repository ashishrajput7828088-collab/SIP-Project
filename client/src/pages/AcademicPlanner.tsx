import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import AppShell from "../components/AppShell";
import { apiFetch } from "../lib/api";
import "./AcademicPlanner.css";

type SavedNote = {
  _id: string;
  title: string;
  fileName: string;
  fileType: string;
  totalPages?: number | null;
  totalSlides?: number | null;
  content: string;
  createdAt: string;
};

export default function AcademicPlanner() {
  const prefersReducedMotion = useReducedMotion();
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [notes, setNotes] = useState("");
  const [activeNoteTitle, setActiveNoteTitle] = useState("");
  const [savedNotes, setSavedNotes] = useState<SavedNote[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [copied, setCopied] = useState(false);

  const loadSavedNotes = async () => {
    try {
      const data = await apiFetch<{ notes?: SavedNote[] }>("/api/planner/notes");
      if (Array.isArray(data.notes)) {
        setSavedNotes(data.notes);
      }
    } catch {
      // Non-blocking
    } finally {
      setLoadingSaved(false);
    }
  };

  useEffect(() => {
    void loadSavedNotes();
  }, []);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0] ?? null;

    setError("");
    setSuccess("");
    setNotes("");
    setCopied(false);

    if (!selectedFile) {
      setFile(null);
      return;
    }

    const allowedExtensions = [".pdf", ".pptx", ".docx", ".txt"];
    const lowerName = selectedFile.name.toLowerCase();
    const supported = allowedExtensions.some((extension) =>
      lowerName.endsWith(extension)
    );
    if (!supported) {
      setFile(null);
      setError("Supported files: PDF, PPTX, DOCX, and TXT.");
      event.target.value = "";
      return;
    }

    if (selectedFile.size > 10 * 1024 * 1024) {
      setFile(null);
      setError("File size must be 10 MB or less.");
      event.target.value = "";
      return;
    }

    setFile(selectedFile);
  };

  const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!file) {
      setError("Please select a syllabus, notes, or study file first.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");
    setNotes("");
    setCopied(false);

    try {
      const formData = new FormData();
      formData.append("document", file);

      const data = await apiFetch<{
        notes?: string;
        totalSlides?: number;
        totalPages?: number;
        fileType?: string;
        fileName?: string;
        savedNote?: SavedNote;
      }>("/api/planner/upload", {
        method: "POST",
        body: formData,
        timeoutMs: 60000,
      });

      if (!data.notes) {
        throw new Error(
          "The document was processed, but no smart notes were returned."
        );
      }

      setNotes(data.notes);
      setActiveNoteTitle(data.fileName || file.name);
      if (data.savedNote) {
        setSavedNotes((prev) => [data.savedNote!, ...prev]);
      } else {
        void loadSavedNotes();
      }
      const detail = data.totalSlides
        ? `${data.totalSlides} slides`
        : data.totalPages
          ? `${data.totalPages} pages`
          : `${String(data.fileType || "file").toUpperCase()} processed`;
      setSuccess(
        `Smart notes generated successfully for ${data.fileName || file.name} · ${detail}`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not upload the document. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyNotes = async () => {
    if (!notes) return;
    try {
      await navigator.clipboard.writeText(notes);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy notes to clipboard.");
    }
  };

  const handleDownloadNotes = () => {
    if (!notes) return;
    const blob = new Blob([notes], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeName = (activeNoteTitle || "smart-notes").replace(/\.[^.]+$/, "");
    a.download = `${safeName}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteNote = async (id: string) => {
    try {
      await apiFetch(`/api/planner/notes/${id}`, { method: "DELETE" });
      setSavedNotes((prev) => prev.filter((item) => item._id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete note.");
    }
  };

  return (
    <AppShell
      title="Academic Planner"
      eyebrow="SMART REVISION NOTES"
      subtitle="Upload study material to generate concise, exam-oriented notes."
    >
      <div className="planner-layout">
        <motion.section
          className="planner-card aven-card"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <div className="planner-file-icon" aria-hidden="true">
            📚
          </div>
          <h2>Upload study material</h2>
          <p className="planner-sub">
            Supported formats: PDF, PowerPoint (.pptx), Word (.docx), and text
            (.txt). Maximum file size: 10 MB.
          </p>

          <form onSubmit={handleUpload} className="planner-form">
            <label htmlFor="academic-pdf" className="planner-file-label">
              <span>📄</span>
              <span>{file ? file.name : "Choose study file (PDF, PPTX, DOCX, TXT)"}</span>
            </label>

            <input
              id="academic-pdf"
              type="file"
              accept=".pdf,.pptx,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={handleFileChange}
            />

            <button
              className="aven-btn-primary planner-upload-button"
              type="submit"
              disabled={loading || !file}
            >
              {loading ? "Generating Smart Notes..." : "Generate Smart Notes"}
            </button>
          </form>

          {error && (
            <p className="aven-alert-error planner-msg" role="alert">
              {error}
            </p>
          )}

          {success && (
            <p className="aven-alert-success planner-msg" role="status">
              {success}
            </p>
          )}
        </motion.section>

        {notes && (
          <motion.section
            className="planner-preview aven-card"
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <div className="planner-preview-header">
              <div>
                <h2>📘 {activeNoteTitle ? `Notes: ${activeNoteTitle}` : "Your Smart Notes"}</h2>
                <p>
                  AI-generated concise revision notes grounded in your uploaded
                  material.
                </p>
              </div>
              <div className="planner-preview-actions">
                <button
                  type="button"
                  className="aven-btn-secondary"
                  onClick={handleCopyNotes}
                >
                  {copied ? "Copied ✓" : "Copy Markdown"}
                </button>
                <button
                  type="button"
                  className="aven-btn-secondary"
                  onClick={handleDownloadNotes}
                >
                  ⬇ Download .md
                </button>
              </div>
            </div>

            <div className="notes-content">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{notes}</ReactMarkdown>
            </div>
          </motion.section>
        )}

        <motion.section
          className="planner-library aven-card"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
        >
          <div className="planner-library-header">
            <div>
              <h2>📂 Saved Smart Notes Library</h2>
              <p>Revisit, copy, or download your previously generated notes.</p>
            </div>
            <span className="aven-badge-gold">{savedNotes.length} saved</span>
          </div>

          {loadingSaved ? (
            <p className="planner-library-empty">Loading saved notes...</p>
          ) : savedNotes.length === 0 ? (
            <p className="planner-library-empty">
              No saved notes yet. Upload a study file above to create your first revision pack.
            </p>
          ) : (
            <div className="planner-notes-grid">
              {savedNotes.map((item) => (
                <article className="planner-note-card" key={item._id}>
                  <div className="planner-note-meta">
                    <span className="planner-note-type">
                      {(item.fileType || "doc").toUpperCase()}
                    </span>
                    <small>
                      {new Date(item.createdAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                      })}
                    </small>
                  </div>
                  <h3>{item.title}</h3>
                  <p className="planner-note-sub">
                    {item.totalSlides
                      ? `${item.totalSlides} slides`
                      : item.totalPages
                        ? `${item.totalPages} pages`
                        : item.fileName}
                  </p>
                  <div className="planner-note-actions">
                    <button
                      type="button"
                      className="aven-btn-secondary"
                      onClick={() => {
                        setNotes(item.content);
                        setActiveNoteTitle(item.title);
                        setSuccess("");
                        setError("");
                      }}
                    >
                      Open Notes
                    </button>
                    <button
                      type="button"
                      className="planner-delete-btn"
                      onClick={() => void handleDeleteNote(item._id)}
                      aria-label={`Delete ${item.title}`}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </motion.section>
      </div>
    </AppShell>
  );
}
