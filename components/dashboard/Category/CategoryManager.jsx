"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useUser } from "@/components/context/UserContext";
import {
  FaChevronRight,
  FaChevronDown,
  FaEdit,
  FaTrash,
  FaPlus,
  FaEye,
  FaEyeSlash,
  FaGripVertical,
} from "react-icons/fa";
import { uploadAdminImage } from "@/lib/uploadImage";

export default function CategoryManager() {
  const { user, refreshUser } = useUser();
  const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Modal states
  const [showCreateMain, setShowCreateMain] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [expandedIds, setExpandedIds] = useState(new Set());
  const [dragState, setDragState] = useState(null); // { id, parentKey }
  const [dragOverId, setDragOverId] = useState(null);
  const [reordering, setReordering] = useState(false);

  const buildTreeFromFlat = (items) => {
    const map = {};
    (items || []).forEach((item) => {
      map[String(item._id)] = { ...item, children: [] };
    });
    const roots = [];
    (items || []).forEach((item) => {
      const node = map[String(item._id)];
      const pid = item.parent ? String(item.parent) : null;
      if (pid && map[pid]) {
        map[pid].children.push(node);
      } else {
        roots.push(node);
      }
    });
    const sortNodes = (arr) => {
      arr.sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)));
      arr.forEach((n) => {
        if (n.children?.length) sortNodes(n.children);
      });
    };
    sortNodes(roots);
    return roots;
  };

  useEffect(() => {
    if (!user) refreshUser();
  }, [user, refreshUser]);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    try {
      const adminResp = await fetch(`${API}/api/admin/categories`, {
        credentials: "include",
        cache: "no-store",
      });
      if (adminResp.ok) {
        const body = await adminResp.json();
        setCategories(buildTreeFromFlat(body.items || []));
        return;
      }
      const resp = await fetch(`${API}/api/products/categories`, {
        cache: "no-store",
      });
      const body = await resp.json();
      if (resp.ok) setCategories(body.categories || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [API]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const toggleExpand = (id) => {
    const newSet = new Set(expandedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setExpandedIds(newSet);
  };

  const handleToggleActive = async (cat) => {
    const nextActive = cat.isActive === false;
    try {
      const resp = await fetch(`${API}/api/admin/categories/${cat._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ isActive: nextActive }),
      });
      const body = await resp.json();
      if (!resp.ok) throw new Error(body.error || "Failed to update visibility");
      fetchCategories();
    } catch (err) {
      alert(err.message);
    }
  };

  const reorderSiblingsInTree = (nodes, parentKey, sourceId, targetId) => {
    const cloneList = (arr) => arr.map((n) => ({ ...n, children: n.children ? cloneList(n.children) : [] }));
    const treeCopy = cloneList(nodes);

    const findAndReorder = (list, currentKey) => {
      if (currentKey === parentKey) {
        const fromIdx = list.findIndex((i) => String(i._id) === String(sourceId));
        const toIdx = list.findIndex((i) => String(i._id) === String(targetId));
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return null;
        const [moved] = list.splice(fromIdx, 1);
        list.splice(toIdx, 0, moved);
        return list.map((item, idx) => {
          item.order = idx;
          return { id: String(item._id), order: idx };
        });
      }
      for (const n of list) {
        if (n.children?.length) {
          const res = findAndReorder(n.children, String(n._id));
          if (res) return res;
        }
      }
      return null;
    };

    const updates = findAndReorder(treeCopy, "root");
    return { treeCopy, updates };
  };

  const handleDropCategory = async (targetCat, parentKey) => {
    setDragOverId(null);
    if (!dragState || dragState.parentKey !== parentKey || dragState.id === String(targetCat._id)) {
      setDragState(null);
      return;
    }
    const { treeCopy, updates } = reorderSiblingsInTree(
      categories,
      parentKey,
      dragState.id,
      String(targetCat._id),
    );
    setDragState(null);
    if (!updates || updates.length === 0) return;

    const prevCategories = categories;
    setCategories(treeCopy);
    setReordering(true);
    try {
      const resp = await fetch(`${API}/api/admin/categories/reorder`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ items: updates }),
      });
      const body = await resp.json();
      if (!resp.ok) throw new Error(body.error || "Failed to save order");
    } catch (err) {
      setCategories(prevCategories);
      alert(err.message);
    } finally {
      setReordering(false);
    }
  };

  const handleDelete = async (cat) => {
    if (!user || user.role !== "admin") return alert("Only admin can delete");
    if (
      !confirm(
        `Delete "${cat.name}"? This will fail if it has children or products.`,
      )
    )
      return;

    try {
      const resp = await fetch(`${API}/api/admin/categories/${cat._id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const body = await resp.json();
      if (!resp.ok) throw new Error(body.error || "Delete failed");
      fetchCategories();
    } catch (err) {
      alert(err.message);
    }
  };

  const filterCategories = (cats) => {
    if (!searchTerm) return cats;
    const term = searchTerm.toLowerCase();
    return cats.filter((cat) => {
      if (cat.name.toLowerCase().includes(term)) return true;
      if (cat.children && cat.children.length) {
        return filterCategories(cat.children).length > 0;
      }
      return false;
    });
  };

  const renderCategory = (cat, depth = 0, parentKey = "root") => {
    const hasChildren = cat.children && cat.children.length > 0;
    const isExpanded = expandedIds.has(cat._id);
    const isHidden = cat.isActive === false;
    const isDragTarget = dragOverId === String(cat._id) && dragState?.parentKey === parentKey;
    const levelLabel =
      cat.level === 0 ? "Main" : cat.level === 1 ? "Sub" : `L${cat.level}`;

    return (
      <div key={cat._id} style={{ paddingLeft: depth * 20 }}>
        <div
          draggable={!searchTerm && !reordering}
          onDragStart={(e) => {
            setDragState({ id: String(cat._id), parentKey });
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(e) => {
            if (dragState?.parentKey === parentKey && dragState.id !== String(cat._id)) {
              e.preventDefault();
              setDragOverId(String(cat._id));
            }
          }}
          onDragLeave={() => {
            if (dragOverId === String(cat._id)) setDragOverId(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            handleDropCategory(cat, parentKey);
          }}
          onDragEnd={() => {
            setDragState(null);
            setDragOverId(null);
          }}
          className={`flex items-center justify-between py-3 px-3 sm:px-4 border-b gap-2 transition ${
            isHidden ? "bg-gray-50 opacity-65" : "hover:bg-gray-50"
          } ${isDragTarget ? "border-t-2 border-t-blue-500 bg-blue-50/40" : ""}`}
        >
          <div className="flex items-center gap-2 sm:gap-4 flex-1 min-w-0">
            {!searchTerm && (
              <span
                className="cursor-grab text-gray-400 hover:text-gray-600 shrink-0"
                title="Drag to reorder"
              >
                <FaGripVertical />
              </span>
            )}
            <button
              onClick={() => hasChildren && toggleExpand(cat._id)}
              className="w-6 h-6 flex items-center justify-center shrink-0"
            >
              {hasChildren ? (
                isExpanded ? (
                  <FaChevronDown className="text-gray-600" />
                ) : (
                  <FaChevronRight className="text-gray-600" />
                )
              ) : (
                <span className="w-2 h-2 bg-gray-300 rounded-full" />
              )}
            </button>

            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gray-100 rounded-lg overflow-hidden flex items-center justify-center shrink-0">
              {cat.images && cat.images[0] ? (
                <img
                  src={cat.images[0].url}
                  alt={cat.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-gray-400 text-xs">No img</div>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium truncate">{cat.name}</span>
                {isHidden && (
                  <span className="rounded-full bg-gray-200 px-2 py-0.5 text-[10px] font-medium text-gray-600">
                    Hidden
                  </span>
                )}
              </div>
              <div className="text-xs text-gray-500">
                ID: {String(cat._id).slice(0, 8)}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <span className="text-xs bg-[#1D1D1F] text-white px-2 py-1 rounded-full hidden sm:inline">
              {levelLabel}
            </span>
            {hasChildren && (
              <span className="text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded-full hidden sm:inline">
                {cat.children.length}
              </span>
            )}

            <button
              onClick={() => handleToggleActive(cat)}
              className={`p-2 rounded-xl ${
                isHidden
                  ? "text-gray-500 hover:bg-gray-200"
                  : "text-green-700 hover:bg-green-50"
              }`}
              title={isHidden ? "Show on storefront" : "Hide from storefront"}
            >
              {isHidden ? <FaEyeSlash /> : <FaEye />}
            </button>

            <button
              onClick={() => setEditingCategory(cat)}
              className="p-2 text-gray-800 hover:bg-gray-100 rounded-xl"
              title="Edit & manage children"
            >
              <FaEdit />
            </button>

            {user?.role === "admin" && (
              <button
                onClick={() => handleDelete(cat)}
                className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                title="Delete"
              >
                <FaTrash />
              </button>
            )}
          </div>
        </div>

        {isExpanded && hasChildren && (
          <div>
            {cat.children.map((child) => renderCategory(child, depth + 1, String(cat._id)))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto bg-white rounded-2xl border border-gray-100 shadow-sm">
      <div className="p-6 border-b">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="text-2xl font-bold text-[#1F2937]">Categories</h2>
          <button
            onClick={() => setShowCreateMain(true)}
            className="px-4 py-2 bg-green-600 text-white rounded-xl hover:bg-green-700 flex items-center gap-2 text-sm shrink-0 transition-colors"
          >
            <FaPlus /> Create Main Category
          </button>
        </div>

        <input
          type="text"
          placeholder="Search categories by name..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full border border-gray-200 px-4 py-2 rounded-xl outline-none transition focus:ring-2 focus:ring-[#1D1D1F] focus:border-[#1D1D1F]"
        />
      </div>

      <div className="overflow-x-auto">
        <div className="flex items-center justify-between bg-gray-50 px-4 py-3 text-sm font-medium text-gray-600">
          <span>Category</span>
          <span className="hidden sm:inline">Level / Actions</span>
        </div>

        {loading ? (
          <div className="text-center py-12 text-gray-500">Loading...</div>
        ) : (
          <div>
            {filterCategories(categories).length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                {searchTerm
                  ? "No categories match your search"
                  : "No categories yet"}
              </div>
            ) : (
              filterCategories(categories).map((cat) => renderCategory(cat))
            )}
          </div>
        )}
      </div>

      {/* Create Main Category Modal */}
      {showCreateMain && (
        <CreateMainModal
          API={API}
          onClose={() => setShowCreateMain(false)}
          onSuccess={() => {
            setShowCreateMain(false);
            fetchCategories();
          }}
        />
      )}

      {/* Edit Category & Manage Children Modal */}
      {editingCategory && (
        <EditCategoryModal
          API={API}
          category={editingCategory}
          userRole={user?.role}
          onClose={() => setEditingCategory(null)}
          onSuccess={() => {
            setEditingCategory(null);
            fetchCategories();
          }}
        />
      )}
    </div>
  );
}

// Create Main Category Modal
function CreateMainModal({ API, onClose, onSuccess }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState([]);
  const [saving, setSaving] = useState(false);

  const handleFile = async (file) => {
    const preview = URL.createObjectURL(file);
    const tempId = Date.now() + Math.random();
    setImages((imgs) => [
      ...imgs,
      { url: preview, __local: true, __tempId: tempId },
    ]);

    try {
      const body = await uploadAdminImage(file, "applebd/categories");

      const asset = {
        public_id: body.asset.public_id,
        url: body.asset.url,
        width: body.asset.width,
        height: body.asset.height,
        format: body.asset.format,
      };

      setImages((imgs) =>
        imgs.map((img) => (img.__tempId === tempId ? asset : img)),
      );
      try {
        URL.revokeObjectURL(preview);
      } catch (e) {}
    } catch (err) {
      setImages((imgs) => imgs.filter((i) => i.__tempId !== tempId));
      alert(err.message || "Upload failed");
    }
  };

  const handleSave = async () => {
    if (!name.trim()) return alert("Category name is required");
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        isActive: true,
      };
      const uploadedImages = images.filter(
        (i) => !i.__local && !i.__tempId && i.public_id,
      );
      if (uploadedImages.length > 0) {
        payload.images = uploadedImages;
      }

      const resp = await fetch(`${API}/api/admin/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Failed to create");
      onSuccess(data.category);
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <h3 className="text-xl font-semibold mb-4">Create Main Category</h3>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2">
                Category Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter category name"
                className="w-full border px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-300"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">
                Description{" "}
                <span className="text-gray-400 font-normal">
                  (shown on category page)
                </span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={`e.g. Browse our best ${name || "products"} with fast delivery across Bangladesh.`}
                className="w-full border px-3 py-2 rounded-lg h-20 resize-none focus:outline-none focus:ring-2 focus:ring-gray-300"
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">Images</label>
              <div className="flex gap-3 flex-wrap">
                {images.map((img, idx) => (
                  <div
                    key={img.public_id || img.__tempId || `img-${idx}`}
                    className="relative w-20 h-20 bg-gray-50 border border-gray-200 rounded-lg overflow-hidden"
                  >
                    <img
                      src={img.url}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                    {img.__local && (
                      <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center">
                        <div className="animate-spin rounded-full h-6 w-6 border-2 border-white border-t-transparent"></div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setImages((imgs) => imgs.filter((_, i) => i !== idx))
                      }
                      disabled={img.__local}
                      className="absolute -top-1 -right-1 bg-red-600 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center hover:bg-red-700 disabled:opacity-50"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <label className="w-20 h-20 flex items-center justify-center border border-dashed rounded-lg cursor-pointer hover:bg-gray-50">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      e.target.files?.[0] && handleFile(e.target.files[0])
                    }
                  />
                  <span className="text-2xl text-gray-400">+</span>
                </label>
              </div>
            </div>
          </div>

          <div className="flex gap-2 mt-6">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-[#1D1D1F] disabled:opacity-50"
            >
              {saving ? "Creating..." : "Create"}
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Edit Category & Manage Children Modal
function EditCategoryModal({ API, category, userRole, onClose, onSuccess }) {
  const [name, setName] = useState(category.name);
  const [description, setDescription] = useState(category.description || "");
  const [images, setImages] = useState(category.images || []);
  const [originalImages, setOriginalImages] = useState(category.images || []);
  const [children, setChildren] = useState(category.children || []);
  const [saving, setSaving] = useState(false);

  // Batch add children
  const [newChildren, setNewChildren] = useState([
    { name: "", description: "", images: [] },
  ]);

  const canAddChildren = true;

  const handleFile = async (file, isParent = true, childIndex = null) => {
    const preview = URL.createObjectURL(file);
    const tempId = Date.now() + Math.random();

    if (isParent) {
      setImages((imgs) => [
        ...imgs,
        { url: preview, __local: true, __tempId: tempId },
      ]);
    } else {
      setNewChildren((kids) =>
        kids.map((k, i) =>
          i === childIndex
            ? {
                ...k,
                images: [
                  ...k.images,
                  { url: preview, __local: true, __tempId: tempId },
                ],
              }
            : k,
        ),
      );
    }

    try {
      const body = await uploadAdminImage(file, "applebd/categories");

      const asset = {
        public_id: body.asset.public_id,
        url: body.asset.url,
        width: body.asset.width,
        height: body.asset.height,
        format: body.asset.format,
      };

      if (isParent) {
        setImages((imgs) =>
          imgs.map((img) => (img.__tempId === tempId ? asset : img)),
        );
      } else {
        setNewChildren((kids) =>
          kids.map((k, i) =>
            i === childIndex
              ? {
                  ...k,
                  images: k.images.map((img) =>
                    img.__tempId === tempId ? asset : img,
                  ),
                }
              : k,
          ),
        );
      }

      try {
        URL.revokeObjectURL(preview);
      } catch (e) {}
    } catch (err) {
      if (isParent) {
        setImages((imgs) => imgs.filter((i) => i.__tempId !== tempId));
      } else {
        setNewChildren((kids) =>
          kids.map((k, i) =>
            i === childIndex
              ? {
                  ...k,
                  images: k.images.filter((img) => img.__tempId !== tempId),
                }
              : k,
          ),
        );
      }
      alert(err.message);
    }
  };

  const handleUpdate = async () => {
    if (!name.trim()) return alert("Category name is required");
    setSaving(true);
    try {
      // Detect removed images to delete from Cloudinary
      const originalImageIds = originalImages
        .map((img) => img.public_id)
        .filter(Boolean);
      const currentImageIds = images
        .map((img) => img.public_id)
        .filter(Boolean);
      const removedImageIds = originalImageIds.filter(
        (id) => !currentImageIds.includes(id),
      );

      // Update parent category
      const payload = {
        name: name.trim(),
        description: description.trim(),
        isActive: true,
      };
      const uploadedImages = images.filter(
        (i) => !i.__local && !i.__tempId && i.public_id,
      );
      payload.images = uploadedImages;

      // Include removed images for Cloudinary cleanup
      if (removedImageIds.length > 0) {
        payload.removedImages = removedImageIds;
      }

      const resp = await fetch(`${API}/api/admin/categories/${category._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error);

      // Create new children in parallel — sequential awaits made adding
      // multiple subcategories at once take one round-trip per row.
      const childrenToCreate = newChildren.filter((child) => child.name.trim());
      await Promise.all(
        childrenToCreate.map((child) => {
          const childPayload = {
            name: child.name.trim(),
            description: (child.description || "").trim(),
            parentId: category._id,
            isActive: true,
          };
          const childImages = child.images.filter(
            (i) => !i.__local && !i.__tempId && i.public_id,
          );
          if (childImages.length > 0) {
            childPayload.images = childImages;
          }

          return fetch(`${API}/api/admin/categories`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify(childPayload),
          }).then(async (resp) => {
            if (!resp.ok) {
              const err = await resp.json();
              throw new Error(err.error || "Failed to create child");
            }
          });
        }),
      );

      onSuccess();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <h3 className="text-xl font-semibold mb-4">
            Edit{" "}
            {category.level === 0
              ? "Main"
              : category.level === 1
                ? "Sub"
                : `Level ${category.level}`}{" "}
            Category
          </h3>

          <div className="space-y-6">
            {/* Parent category info */}
            <div className="border border-gray-200 rounded-lg p-4">
              <h4 className="font-medium mb-3">Category Details</h4>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full border px-3 py-2 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">
                    Description{" "}
                    <span className="text-gray-400 font-normal">
                      (shown on category page)
                    </span>
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={`e.g. Browse our best ${name || "products"} with fast delivery across Bangladesh.`}
                    className="w-full border px-3 py-2 rounded-lg h-20 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">
                    Images
                  </label>
                  <div className="flex gap-3 flex-wrap">
                    {images.map((img, idx) => (
                      <div
                        key={img.public_id || img.__tempId || `img-${idx}`}
                        className="relative w-20 h-20 bg-gray-50 border border-gray-200 rounded-lg overflow-hidden"
                      >
                        <img
                          src={img.url}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                        {img.__local && (
                          <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center">
                            <div className="animate-spin rounded-full h-6 w-6 border-2 border-white border-t-transparent"></div>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setImages((imgs) =>
                              imgs.filter((_, i) => i !== idx),
                            )
                          }
                          disabled={img.__local}
                          className="absolute -top-1 -right-1 bg-red-600 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center hover:bg-red-700 disabled:opacity-50"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <label className="w-20 h-20 flex items-center justify-center border border-dashed rounded-lg cursor-pointer hover:bg-gray-50">
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          e.target.files?.[0] &&
                          handleFile(e.target.files[0], true)
                        }
                      />
                      <span className="text-2xl text-gray-400">+</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Add children section */}
            {canAddChildren && (
              <div className="border border-gray-200 rounded-lg p-4 bg-blue-50">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-medium">Add Subcategories</h4>
                  <button
                    onClick={() =>
                      setNewChildren([
                        ...newChildren,
                        { name: "", description: "", images: [] },
                      ])
                    }
                    className="text-sm px-3 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                  >
                    + Add Row
                  </button>
                </div>

                <div className="space-y-3">
                  {newChildren.map((child, idx) => (
                    <div key={idx} className="bg-white p-3 rounded-lg border">
                      <div className="flex gap-3">
                        <div className="flex-1 space-y-2">
                          <input
                            value={child.name}
                            onChange={(e) =>
                              setNewChildren((kids) =>
                                kids.map((k, i) =>
                                  i === idx
                                    ? { ...k, name: e.target.value }
                                    : k,
                                ),
                              )
                            }
                            placeholder="Subcategory name"
                            className="w-full border px-3 py-2 rounded-lg"
                          />
                          <textarea
                            value={child.description || ""}
                            onChange={(e) =>
                              setNewChildren((kids) =>
                                kids.map((k, i) =>
                                  i === idx
                                    ? { ...k, description: e.target.value }
                                    : k,
                                ),
                              )
                            }
                            placeholder="Description (optional)"
                            className="w-full border px-3 py-2 rounded-lg h-16 resize-none text-sm"
                          />
                        </div>

                        <div className="flex gap-2">
                          {child.images.map((img, imgIdx) => (
                            <div
                              key={
                                img.public_id ||
                                img.__tempId ||
                                `child-${idx}-img-${imgIdx}`
                              }
                              className="relative w-16 h-16 bg-gray-50 border border-gray-200 rounded-lg overflow-hidden"
                            >
                              <img
                                src={img.url}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                              {img.__local && (
                                <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center">
                                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setNewChildren((kids) =>
                                    kids.map((k, i) =>
                                      i === idx
                                        ? {
                                            ...k,
                                            images: k.images.filter(
                                              (_, ii) => ii !== imgIdx,
                                            ),
                                          }
                                        : k,
                                    ),
                                  )
                                }
                                disabled={img.__local}
                                className="absolute -top-1 -right-1 bg-red-600 text-white rounded-full w-4 h-4 text-xs flex items-center justify-center hover:bg-red-700 disabled:opacity-50"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                          <label className="w-16 h-16 flex items-center justify-center border border-dashed rounded-lg cursor-pointer hover:bg-gray-50">
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                e.target.files?.[0] &&
                                handleFile(e.target.files[0], false, idx)
                              }
                            />
                            <span className="text-xl text-gray-400">+</span>
                          </label>
                        </div>

                        <button
                          onClick={() =>
                            setNewChildren((kids) =>
                              kids.filter((_, i) => i !== idx),
                            )
                          }
                          className="px-2 text-red-600 hover:bg-red-50 rounded-lg"
                        >
                          <FaTrash />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Existing children list */}
            {children.length > 0 && (
              <div className="border border-gray-200 rounded-lg p-4">
                <h4 className="font-medium mb-3">
                  Existing Subcategories ({children.length})
                </h4>
                <div className="text-sm text-gray-600">
                  Click on child categories in the main list to edit them
                  individually.
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2 mt-6">
            <button
              onClick={handleUpdate}
              disabled={saving}
              className="px-4 py-2 bg-gray-800 text-white rounded-lg hover:bg-[#1D1D1F] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save All Changes"}
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
