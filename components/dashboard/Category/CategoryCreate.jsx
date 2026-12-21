"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@/components/context/UserContext";
import MediaPicker from "@/components/dashboard/MediaPicker";
import { uploadAdminImage } from "@/lib/uploadImage";

const findNode = (nodes, id) => {
  if (!id) return null;
  for (const n of nodes || []) {
    if (String(n._id) === String(id)) return n;
    if (n.children) {
      const res = findNode(n.children, id);
      if (res) return res;
    }
  }
  return null;
};

export default function CategoryCreate({ onSuccess }) {
  const router = useRouter();
  const { user, refreshUser } = useUser();
  const API = process.env.NEXT_PUBLIC_API_URL || "https://api.applebd.com";

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState([]);
  const [tree, setTree] = useState([]);
  const [selectedPath, setSelectedPath] = useState([]);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    if (!user) refreshUser();
  }, [user, refreshUser]);

  useEffect(() => {
    fetch(`${API}/api/products/categories`, { cache: "no-store" })
      .then((r) => r.json())
      .then((b) => setTree(b.categories || []))
      .catch(() => setTree([]));
  }, [API]);

  const handleFile = async (file) => {
    const preview = URL.createObjectURL(file);
    setImages((imgs) => [
      ...imgs,
      { url: preview, __local: true, uploading: true },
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
        imgs.map((img) => (img.__local && img.url === preview ? asset : img)),
      );
      try {
        URL.revokeObjectURL(preview);
      } catch {}
    } catch (err) {
      setImages((imgs) =>
        imgs.filter((i) => !(i.__local && i.url === preview)),
      );
      alert(err.message || "Upload failed");
    }
  };

  const removeImageAt = (idx) =>
    setImages((imgs) => imgs.filter((_, i) => i !== idx));

  const handleSave = async () => {
    if (!name.trim()) return alert("Category name is required");
    setSaving(true);
    try {
      const parentId = selectedPath.length > 0 ? selectedPath[selectedPath.length - 1] : "";

      const payload = {
        name: name.trim(),
        description: description.trim(),
        parentId: parentId || undefined,
        isActive,
      };
      if (images.length > 0)
        payload.images = images.filter((img) => !img.__local);

      const resp = await fetch(`${API}/api/admin/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Failed to create category");
      if (onSuccess) onSuccess(data.category);
      else router.push("/dashboard/categories");
    } catch (err) {
      alert(err.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto bg-white p-6 rounded-lg shadow">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-semibold">Create category</h2>
        <button
          onClick={() => router.push("/dashboard/categories")}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm shrink-0"
        >
          Back
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium">Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border px-3 py-2 rounded-lg"
            placeholder="e.g. Power Bank"
          />
        </div>

        <div>
          <label className="block text-sm font-medium">
            Description{" "}
            <span className="text-gray-400 font-normal">
              (shown on category page)
            </span>
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full border px-3 py-2 rounded-lg h-24 resize-none"
            placeholder={`e.g. Browse our best ${name || "products"} with fast delivery across Bangladesh.`}
          />
        </div>

        <div>
          <label className="block text-sm font-medium">Images</label>
          <div className="flex gap-3 flex-wrap mt-2">
            {images.map((img, idx) => (
              <div
                key={idx}
                className="relative w-24 h-24 bg-gray-50 border border-gray-200 rounded-lg overflow-hidden"
              >
                <img
                  src={img.url}
                  alt={name || "category"}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeImageAt(idx)}
                  className="absolute -top-1 -right-1 bg-red-600 text-white rounded-full w-6 h-6 text-xs"
                >
                  ×
                </button>
              </div>
            ))}
            <label className="w-24 h-24 flex items-center justify-center border border-dashed rounded-lg cursor-pointer text-sm text-gray-500 bg-white">
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) =>
                  e.target.files?.[0] && handleFile(e.target.files[0])
                }
              />
              Upload
            </label>
            <button
              type="button"
              onClick={() => setShowPicker(true)}
              className="w-24 h-24 flex flex-col items-center justify-center border border-dashed border-gray-300 rounded-lg cursor-pointer text-xs text-gray-500 bg-gray-50 hover:bg-gray-100 gap-1"
            >
              <span className="text-lg">🖼</span>Library
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            Recommended: square image (e.g. 800×800).
          </p>
          <MediaPicker
            open={showPicker}
            onSelect={(asset) => {
              setImages((imgs) => [
                ...imgs,
                { url: asset.url, public_id: asset.public_id },
              ]);
              setShowPicker(false);
            }}
            onClose={() => setShowPicker(false)}
          />
        </div>

        <div>
          <label className="block text-sm font-medium">
            Parent category (choose hierarchy)
          </label>
          <div className="flex flex-col gap-2">
            <select
              value={selectedPath[0] || ""}
              onChange={(e) => setSelectedPath(e.target.value ? [e.target.value] : [])}
              className="w-full border px-3 py-2 rounded-lg"
            >
              <option value="">(no parent / top level)</option>
              {tree
                .filter((n) => n.level === 0)
                .map((n) => (
                  <option key={n._id} value={n._id}>
                    {n.name}
                  </option>
                ))}
            </select>
            {selectedPath.map((selectedId, idx) => {
              const children = findNode(tree, selectedId)?.children || [];
              if (children.length === 0) return null;
              return (
                <select
                  key={selectedId}
                  value={selectedPath[idx + 1] || ""}
                  onChange={(e) => {
                    const newPath = selectedPath.slice(0, idx + 1);
                    if (e.target.value) newPath.push(e.target.value);
                    setSelectedPath(newPath);
                  }}
                  className="w-full border px-3 py-2 rounded-lg"
                >
                  <option value="">(direct child of selected)</option>
                  {children.map((n) => (
                    <option key={n._id} value={n._id}>
                      {n.name}
                    </option>
                  ))}
                </select>
              );
            })}
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          <span>Active (visible on storefront)</span>
        </label>

        <div className="flex gap-2">
          <button
            onClick={handleSave}
            className="px-3 py-2 bg-gray-800 text-white rounded-lg"
            disabled={saving}
          >
            {saving ? "Saving…" : "Create Category"}
          </button>
          <button
            onClick={() => router.push("/dashboard/categories")}
            className="px-3 py-2 border border-gray-200 rounded-lg"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
