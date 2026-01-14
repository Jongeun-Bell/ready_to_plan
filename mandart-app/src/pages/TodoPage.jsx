// src/pages/TodoPage.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { getTodos, createTodo, updateTodo, deleteTodo } from "../api/todos.js";
import { formatSaved30m } from "../features/utils/time.js";

const AUTOSAVE_DELAY_MS = 3000;

export default function TodoPage() {
  const { isLoggedIn, user } = useAuth();
  const name = user?.name || "You";

  const [text, setText] = useState("");
  const [items, setItems] = useState([]);

  // UX
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // 편집 상태
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState("");

  // autosave UX
  const [autoSaving, setAutoSaving] = useState(false);
  const autosaveTimer = useRef(null);

  // saved indicator (Todo는 페이지 단위로 보여줌)
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState(null);


  // --------------------------
  // 1) 목록 불러오기
  // --------------------------
  const fetchTodos = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getTodos();
      setItems(Array.isArray(data.items) ? data.items : []);
      setLastSavedAt(Date.now());
      setDirty(false);
    } catch (e) {
      setError("Failed to load todos. Is backend running?");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    fetchTodos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);

  // --------------------------
  // 2) 그룹핑
  // --------------------------
  const grouped = useMemo(() => {
    const result = { todo: [], done: [] };
    for (const it of items) {
      if (it.status === "done") result.done.push(it);
      else result.todo.push(it);
    }
    return result;
  }, [items]);

  // --------------------------
  // 3) CRUD
  // --------------------------
  const addItem = async (e) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;

    setError("");
    try {
      await createTodo(v);
      setText("");
      await fetchTodos();
    } catch (e) {
      setError("Failed to create todo.");
    }
  };

  const removeItem = async (id) => {
    const ok = window.confirm("Delete this todo? This cannot be undone.");
    if (!ok) return;

    setError("");
    try {
      await deleteTodo(id);
      await fetchTodos();
    } catch (e) {
      setError("Failed to delete todo.");
    }
  };

  const toggleDone = async (it) => {
    const nextStatus = it.status === "done" ? "todo" : "done";
    setError("");
    try {
      await updateTodo(it.id, { status: nextStatus });
      await fetchTodos();
    } catch (e) {
      setError("Failed to update status.");
    }
  };

  // 편집 시작/취소
  const startEdit = (it) => {
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    setAutoSaving(false);

    setEditingId(it.id);
    setEditingText(it.text);
    setDirty(false);
  };

  const cancelEdit = () => {
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    setAutoSaving(false);

    setEditingId(null);
    setEditingText("");
    setDirty(false);
  };

  // 즉시 저장 (Save 버튼/Enter)
  const saveEditNow = async (it) => {
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);

    const v = editingText.trim();
    if (!v) return;

    setError("");
    try {
      setAutoSaving(true);
      await updateTodo(it.id, { text: v });
      await fetchTodos();
      setLastSavedAt(Date.now());
      setDirty(false);
      cancelEdit();
    } catch (e) {
      setError("Failed to update todo text.");
    } finally {
      setAutoSaving(false);
    }
  };

  // --------------------------
  // 3.5) 자동저장 (편집 중 입력 멈추면 3초 후 저장)
  // --------------------------
  useEffect(() => {
    if (!editingId) return;

    const v = editingText.trim();
    if (!v) return;

    setDirty(true);

    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);

    autosaveTimer.current = setTimeout(async () => {
      try {
        setAutoSaving(true);
        setError("");

        await updateTodo(editingId, { text: v });
        await fetchTodos();

        setLastSavedAt(Date.now());
        setDirty(false);

        // 자동저장 후 편집 종료(원하면 유지해도 됨)
        setEditingId(null);
        setEditingText("");
      } catch (e) {
        setError("Auto-save failed.");
      } finally {
        setAutoSaving(false);
      }
    }, AUTOSAVE_DELAY_MS);

    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingText, editingId]);

  // --------------------------
  // 4) Saved 표시 텍스트
  // --------------------------
  const savedText = useMemo(() => {
    if (!isLoggedIn) return "";

    if (autoSaving) return "Saving…";
    if (editingId && dirty) return "Unsaved changes";

    if (!lastSavedAt) return "";
    return formatSaved30m(lastSavedAt);
  }, [isLoggedIn, autoSaving, editingId, dirty, lastSavedAt]);

  // --------------------------
  // 5) Column
  // --------------------------
  const Column = ({ title, list }) => (
    <section className="todo-col">
      <header className="todo-col-head">
        <h3 className="todo-col-title">{title}</h3>
        <span className="todo-col-count">{list.length}</span>
      </header>

      <div className="todo-col-body">
        {loading ? (
          <div className="todo-empty">Loading...</div>
        ) : list.length === 0 ? (
          <div className="todo-empty">No items</div>
        ) : (
          list.map((it) => {
            const isDone = it.status === "done";
            const isEditing = editingId === it.id;

            return (
              <article className={`todo-item ${isDone ? "done" : ""}`} key={it.id}>
                {isEditing ? (
                  <div className="todo-edit-row">
                    <input
                      className="input todo-edit-input"
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveEditNow(it);
                        if (e.key === "Escape") cancelEdit();
                      }}
                      autoFocus
                    />

                    <div className="todo-edit-actions">
                      <button type="button" className="todo-mini-btn" onClick={() => saveEditNow(it)}>
                        Save
                      </button>
                      <button type="button" className="todo-mini-btn ghost" onClick={cancelEdit}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="todo-rowline">
                    <button
                      type="button"
                      className={`todo-check ${isDone ? "checked" : ""}`}
                      aria-label={isDone ? "Undo to To-do" : "Mark as Done"}
                      title={isDone ? "Undo" : "Done"}
                      onClick={() => toggleDone(it)}
                    >
                      {isDone ? "✓" : "□"}
                    </button>

                    <div className="todo-text">{it.text}</div>

                    <div className="todo-actions">
                      <button type="button" className="todo-action-btn" onClick={() => startEdit(it)}>
                        Edit
                      </button>
                      <button type="button" className="todo-action-btn danger" onClick={() => removeItem(it.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );

  // --------------------------
  // 6) 로그인 안내
  // --------------------------
  if (!isLoggedIn) {
    return (
      <main className="page">
        <div className="panel">
          <div className="page-head">
            <h1 className="panel-title">To-do list</h1>
            <p className="muted">Please log in to use your to-do list.</p>
          </div>
        </div>
      </main>
    );
  }

  // --------------------------
  // 7) UI
  // --------------------------
  return (
    <main className="page">
      <div className="panel">
        <div className="page-head">
          <h1 className="panel-title">To-do list</h1>
          <p className="muted">{name}'s to-do list</p>

          {/* ✅ Saved 고정 슬롯 */}
          <div className="save-indicator" aria-live="polite" style={{ marginTop: 8, minHeight: 18 }}>
            {savedText || "\u00A0"}
          </div>
        </div>

        {error && <div className="error">{error}</div>}

        <form className="todo-form" onSubmit={addItem}>
          <input
            className="input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="What do you have to do?"
          />
          <button className="btn primary" type="submit" disabled={loading}>
            Add
          </button>
        </form>

        <div className="todo-board todo-board-2">
          <Column title="To-do" list={grouped.todo} />
          <Column title="Done" list={grouped.done} />
        </div>
      </div>
    </main>
  );
}
