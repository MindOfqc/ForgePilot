"use client";

import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import type { Account } from "@/components/account";
import { Save, Upload, X } from "@/components/ui/sketch-icons";
import { apiUpload } from "@/lib/api";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function ProfileEditor({ account, onClose, onSaved }: {
  account: Account;
  onClose: () => void;
  onSaved: (account: Account) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(account.name);
  const [bio, setBio] = useState(account.bio || "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function selectAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (!selected) return;
    if (!AVATAR_TYPES.has(selected.type)) {
      setError("请选择 JPG、PNG 或 WebP 图片。");
      event.target.value = "";
      return;
    }
    if (selected.size > MAX_AVATAR_BYTES) {
      setError("头像图片不能超过 5 MB。");
      event.target.value = "";
      return;
    }
    setFile(selected);
    setRemoveAvatar(false);
    setError("");
  }

  function clearAvatar() {
    setFile(null);
    setRemoveAvatar(true);
    setError("");
    if (fileRef.current) fileRef.current.value = "";
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) { setError("请输入昵称。"); return; }
    setSaving(true);
    setError("");
    const data = new FormData();
    data.set("name", name.trim());
    data.set("bio", bio);
    if (file) data.set("avatar", file);
    else if (removeAvatar) data.set("remove_avatar", "true");
    try {
      onSaved(await apiUpload<Account>("/api/account/profile", data));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "保存失败，请重试。");
    } finally {
      setSaving(false);
    }
  }

  const avatarSrc = file ? preview : removeAvatar ? null : account.avatar_url;

  return <dialog ref={dialogRef} className="profile-dialog" aria-labelledby="profile-title" onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}>
    <div className="profile-header">
      <div><span className="profile-eyebrow">YOUR PROFILE</span><h2 id="profile-title">个人资料</h2><p>让团队更容易认识你。</p></div>
      <button className="profile-close" type="button" aria-label="关闭个人资料" disabled={saving} onClick={onClose}><X size={22} aria-hidden="true" /></button>
    </div>
    <form className="profile-form" onSubmit={save}>
      <section className="profile-avatar-panel" aria-label="头像设置">
        <Avatar account={{ ...account, name: name || account.name }} imageSrc={avatarSrc} />
        <div className="profile-avatar-content">
          <strong>设置你的头像</strong>
          <p>JPG、PNG 或 WebP，最大 5 MB；图片将居中裁剪为正方形。</p>
          <div className="profile-avatar-actions">
            <label className={`profile-upload ${saving ? "is-disabled" : ""}`}><Upload size={18} aria-hidden="true" /> 选择图片<input ref={fileRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={saving} onChange={selectAvatar} /></label>
            {(file || (account.avatar_url && !removeAvatar)) && <button type="button" disabled={saving} onClick={clearAvatar}>移除头像</button>}
          </div>
        </div>
      </section>
      <label className="profile-field">昵称 <span>在交流室中显示</span><input required maxLength={64} value={name} onChange={(event) => setName(event.target.value)} placeholder="给自己起个名字" /></label>
      <label className="profile-field">个人简介 <span>仅自己可见</span><textarea maxLength={160} rows={3} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="介绍一下自己，或者写一句喜欢的话" /><small>{bio.length}/160</small></label>
      <div className="profile-email"><span>登录邮箱</span><strong>{account.email}</strong></div>
      {error && <p className="auth-notice" role="alert">{error}</p>}
      <div className="profile-footer"><button className="profile-cancel" type="button" disabled={saving} onClick={onClose}>取消</button><button className="profile-save" type="submit" disabled={saving}><Save size={19} aria-hidden="true" />{saving ? "保存中…" : "保存资料"}</button></div>
    </form>
  </dialog>;
}
