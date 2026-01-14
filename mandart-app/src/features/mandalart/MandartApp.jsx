// src/features/mandalart/MandartApp.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Plus, Trash2, Edit2, ChevronDown, ChevronUp } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import MandalartGrid from "./MandalartGrid.jsx";
import { formatSaved30m } from "../utils/time.js";

import {
  getMandalarts,
  createMandalart,
  updateMandalart,
  deleteMandalart as deleteMandalartApi,
} from "../../api/mandalarts.js";

const AUTOSAVE_DELAY_MS = 3000;

function koDateFromSec(sec) {
  if (!sec) return "";
  try {
    return new Date(sec * 1000).toLocaleDateString("ko-KR");
  } catch {
    return "";
  }
}

export default function MandartApp() {
  const { user, isLoggedIn } = useAuth();

  const [mandarts, setMandarts] = useState([]);
  const [currentMandart, setCurrentMandart] = useState(null);

  const [isEditing, setIsEditing] = useState(false);
  const [expandedCategory, setExpandedCategory] = useState(null);

  // UX
  const [loading, setLoading] = useState(false); // 수동 동작(불러오기/저장/삭제)
  const [error, setError] = useState("");

  // autosave UX
  const [autoSaving, setAutoSaving] = useState(false);
  const autosaveTimer = useRef(null);

  // saved indicator 상태
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState(null); // Date.now() (ms)

  // --------------------------
  // 1) 서버에서 목록 불러오기
  // --------------------------
  const fetchMandalarts = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getMandalarts(); // { who, items, count }
      const items = Array.isArray(data.items) ? data.items : [];

      // rec: { id, data, created_at(sec), updated_at(sec) }
      const plans = items.map((rec) => ({
        ...(rec.data || {}),
        id: rec.id,
        createdAt: rec.data?.createdAt || koDateFromSec(rec.created_at),
      }));

      setMandarts(plans);
      setCurrentMandart(plans[0] || null);

      setIsEditing(false);
      setExpandedCategory(null);

      setDirty(false);
      setLastSavedAt(plans[0] ? Date.now() : null);
    } catch (e) {
      setError("Failed to load mandalarts. Is backend running? (or session expired)");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    fetchMandalarts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);

  // --------------------------
  // 2) 서버 저장 로직 (POST/PUT 공용)
  // --------------------------
  const persistMandart = async (plan) => {
    const isTemp = String(plan.id).startsWith("temp-");

    // 백엔드가 "data 통째" 저장하는 구조니까 plan을 그대로 data로 보냄
    // 단, id는 서버에서 따로 관리하므로 data에 id를 넣어도 크게 문제는 없지만
    // 혼동 방지용으로 제거한 복사본을 보냄.
    const { id, ...dataToSave } = plan;

    if (isTemp) {
      // POST /mandalarts -> { id }
      const created = await createMandalart(dataToSave);
      return { ...plan, id: created.id };
    }

    // PUT /mandalarts/{id} -> { ok, updated_id }
    await updateMandalart(plan.id, dataToSave);
    return plan;
  };

  // --------------------------
  // 3) 변경 반영 헬퍼 (dirty 세팅 포함)
  // --------------------------
  const patchCurrent = (patch) => {
    setCurrentMandart((prev) => {
      if (!prev) return prev;
      const next = typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
      return next;
    });
    setDirty(true);
  };

  // --------------------------
  // 4) 자동 저장 (입력 멈추면 3초 후 저장)
  // --------------------------
  useEffect(() => {
    if (!isLoggedIn) return;
    if (!isEditing) return;
    if (!currentMandart) return;

    // 제목 없으면 자동저장 X
    if (!currentMandart.title?.trim()) return;

    // 변경 없으면 저장 안함
    if (!dirty) return;

    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);

    autosaveTimer.current = setTimeout(async () => {
      try {
        setAutoSaving(true);
        setError("");

        const saved = await persistMandart(currentMandart);

        // 리스트 반영 (temp -> real id 포함)
        setMandarts((prev) => {
          const removedOld = prev.filter((m) => m.id !== currentMandart.id);
          const exists = removedOld.some((m) => m.id === saved.id);
          return exists ? removedOld.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...removedOld];
        });

        setCurrentMandart(saved);
        setDirty(false);
        setLastSavedAt(Date.now());
      } catch (e) {
        setError("Auto-save failed. (session expired?)");
      } finally {
        setAutoSaving(false);
      }
    }, AUTOSAVE_DELAY_MS);

    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, currentMandart, dirty, isLoggedIn]);

  // --------------------------
  // 5) Saved 표시 텍스트
  // --------------------------
  const savedText = useMemo(() => {
    if (!currentMandart) return "";
    if (autoSaving) return "Saving…";
    if (dirty) return "Unsaved changes";
    if (!lastSavedAt) return "";
    return formatSaved30m(lastSavedAt);
  }, [currentMandart, autoSaving, dirty, lastSavedAt]);

  // --------------------------
  // 6) 로그인 안 했으면 안내
  // --------------------------
  if (!isLoggedIn) {
    return (
      <main className="page mandalart-page">
        <div className="panel" style={{ maxWidth: 560, margin: "0 auto" }}>
          <h2 className="panel-title">Login required</h2>
          <p className="muted">Please log in from the top navbar to use your Mandalart.</p>
        </div>
      </main>
    );
  }

  // --------------------------
  // 7) 새 만다라트 생성 (temp)
  // --------------------------
  const createNewMandart = () => {
    const newMandart = {
      id: `temp-${Date.now()}`,
      title: "",
      categories: Array.from({ length: 8 }).map(() => ({
        name: "",
        items: Array.from({ length: 8 }).map(() => ""),
      })),
      createdAt: new Date().toLocaleDateString("ko-KR"),
    };

    setMandarts((prev) => [newMandart, ...prev]);
    setCurrentMandart(newMandart);

    setIsEditing(true);
    setExpandedCategory(0);

    setDirty(false);
    setLastSavedAt(null);
  };

  // --------------------------
  // 8) 수동 저장 (즉시 저장)
  // --------------------------
  const saveMandartNow = async () => {
    if (!currentMandart) return;

    if (!currentMandart.title?.trim()) {
      alert("Please enter the final goal title.");
      return;
    }

    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);

    setLoading(true);
    setError("");

    try {
      const saved = await persistMandart(currentMandart);

      // 리스트 반영 (temp -> real id 포함)
      setMandarts((prev) => {
        const removedOld = prev.filter((m) => m.id !== currentMandart.id);
        const exists = removedOld.some((m) => m.id === saved.id);
        return exists ? removedOld.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...removedOld];
      });

      setCurrentMandart(saved);
      setDirty(false);
      setLastSavedAt(Date.now());

      setIsEditing(false);
      setExpandedCategory(null);

      // 서버와 동기화 (최신 목록)
      await fetchMandalarts();
    } catch (e) {
      setError("Failed to save mandalart. (session expired?)");
    } finally {
      setLoading(false);
    }
  };

  // --------------------------
  // 9) 삭제
  // --------------------------
  const deleteMandart = async (id) => {
    const ok = window.confirm("Delete this Mandalart? This cannot be undone.");
    if (!ok) return;

    setLoading(true);
    setError("");

    try {
      const isTemp = String(id).startsWith("temp-");
      if (!isTemp) await deleteMandalartApi(id);

      const next = mandarts.filter((m) => m.id !== id);
      setMandarts(next);

      if (currentMandart?.id === id) {
        setCurrentMandart(next[0] || null);
        setIsEditing(false);
        setExpandedCategory(null);
        setDirty(false);
        setLastSavedAt(next[0] ? Date.now() : null);
      }
    } catch (e) {
      setError("Failed to delete mandalart.");
    } finally {
      setLoading(false);
    }
  };

  // --------------------------
  // 10) PDF Export
  // --------------------------
  const exportPDF = async () => {
    if (!currentMandart) return;
    const mod = await import("./exportMandalartPdf.js");
    await mod.exportMandalartPdf(currentMandart, user?.name || "Guest");
  };

  // --------------------------
  // UI
  // --------------------------
  return (
    <main className="page mandalart-page">
      <div className="mandalart-layout">
        {/* LEFT */}
        <aside className="panel mandalart-side">
          <div className="page-head">
            <h2 className="panel-title">Mandalart</h2>
            <p className="muted">{user?.name ? `Hi ${user.name}! Let's do it` : "게스트"}</p>
          </div>

          <button className="btn primary" onClick={createNewMandart} disabled={loading}>
            <Plus size={16} />
            Create new Mandalart
          </button>

          {error && (
            <div className="error" style={{ marginTop: 12 }}>
              {error}
            </div>
          )}
          {loading && (
            <div className="muted" style={{ marginTop: 8 }}>
              Loading...
            </div>
          )}

          <div className="mandalart-list">
            {mandarts.length === 0 ? (
              <div className="empty">
                <p className="muted">No Mandalart yet — add one!</p>
              </div>
            ) : (
              mandarts.map((m) => {
                const active = currentMandart?.id === m.id;
                return (
                  <button
                    key={m.id}
                    className={`mandalart-item ${active ? "active" : ""}`}
                    onClick={() => {
                      setCurrentMandart(m);
                      setIsEditing(false);
                      setExpandedCategory(null);

                      setDirty(false);
                      setLastSavedAt(Date.now());
                    }}
                  >
                    <div className="mandalart-item-title">{m.title || "(Untitled)"}</div>
                    <div className="mandalart-item-sub">{m.createdAt || ""}</div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT */}
        <section className="panel mandalart-main">
          {!currentMandart ? (
            <div className="empty">
              <h3 className="panel-title" style={{ marginBottom: 6 }}>
                No Mandalart selected
              </h3>
              <p className="muted">Select “Create new Mandalart” from the left to get started.</p>
            </div>
          ) : (
            <>
              {/* 헤더: 좌(타이틀+Saved) / 우(버튼들) */}
              <div className="mandalart-head" style={{ display: "flex", justifyContent: "space-between", gap: 18 }}>
                {/* LEFT */}
                <div className="mandalart-titlewrap" style={{ minWidth: 0, flex: 1 }}>
                  <div className="label">Final goal</div>

                  {!isEditing ? (
                    <h2 className="mandalart-title" style={{ margin: "6px 0 0" }}>
                      {currentMandart.title || "(Final goal not entered)"}
                    </h2>
                  ) : (
                    <input
                      className="input"
                      placeholder="Enter the final goal"
                      value={currentMandart.title}
                      onChange={(e) => patchCurrent({ title: e.target.value })}
                      style={{ marginTop: 10, maxWidth: 360 }}
                    />
                  )}

                  <div className="save-indicator" aria-live="polite" style={{ marginTop: 8, minHeight: 18 }}>
                    {savedText || "\u00A0"}
                  </div>
                </div>

                {/* RIGHT */}
                <div className="mandalart-head-actions" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                  {!isEditing && (
                    <button className="btn" onClick={() => setIsEditing(true)} disabled={loading}>
                      <Edit2 size={16} />
                      Edit
                    </button>
                  )}

                  <button className="btn" onClick={exportPDF} disabled={loading}>
                    <Download size={16} />
                    Export PDF
                  </button>

                  <button className="btn danger" onClick={() => deleteMandart(currentMandart.id)} disabled={loading}>
                    <Trash2 size={16} />
                    Delete
                  </button>
                </div>
              </div>

              {/* 9×9 보드 */}
              <div className="mandalart-gridwrap">
                <MandalartGrid plan={currentMandart} />
              </div>

              {/* 편집 */}
              {isEditing && (
                <div className="mandalart-editor">
                  {currentMandart.categories?.map((cat, catIdx) => (
                    <div className="mandalart-accordion" key={catIdx}>
                      <button
                        className="mandalart-acc-head"
                        onClick={() => setExpandedCategory(expandedCategory === catIdx ? null : catIdx)}
                        type="button"
                      >
                        <div className="mandalart-acc-title">
                          <span>Category {catIdx + 1}</span>
                          <input
                            className="input mandalart-cat-input"
                            placeholder="Category name"
                            value={cat.name}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              patchCurrent((prev) => {
                                const newCats = [...prev.categories];
                                newCats[catIdx] = { ...newCats[catIdx], name: e.target.value };
                                return { ...prev, categories: newCats };
                              });
                            }}
                          />
                        </div>
                        {expandedCategory === catIdx ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                      </button>

                      {expandedCategory === catIdx && (
                        <div className="mandalart-acc-body">
                          {cat.items?.map((item, itemIdx) => (
                            <textarea
                              key={itemIdx}
                              className="textarea"
                              placeholder={`Sub goal ${itemIdx + 1}`}
                              rows={2}
                              value={item}
                              onChange={(e) => {
                                patchCurrent((prev) => {
                                  const newCats = [...prev.categories];
                                  const items = [...newCats[catIdx].items];
                                  items[itemIdx] = e.target.value;
                                  newCats[catIdx] = { ...newCats[catIdx], items };
                                  return { ...prev, categories: newCats };
                                });
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ))}

                  <div className="mandalart-edit-actions">
                    <button className="btn primary" onClick={saveMandartNow} disabled={loading}>
                      Save
                    </button>
                    <button
                      className="btn"
                      onClick={() => {
                        setIsEditing(false);
                        setExpandedCategory(null);
                        setDirty(false);
                      }}
                      disabled={loading}
                      type="button"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
