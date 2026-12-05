"use client";

import Image from "next/image";
import { useState } from "react";
import { Crown } from "@/components/ui/sketch-icons";
import { API_BASE_URL } from "@/lib/api";

export type AvatarAccount = { name: string; is_admin: boolean; avatar_url?: string | null };

export function Avatar({ account, imageSrc }: { account: AvatarAccount; imageSrc?: string | null }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const value = imageSrc === undefined ? account.avatar_url : imageSrc;
  const src = value?.startsWith("/") ? `${API_BASE_URL}${value}` : value;
  const initial = (Array.from(account.name.trim())[0] || "?").toUpperCase();

  return <span className={`account-avatar ${account.is_admin ? "account-avatar-admin" : ""}`} role="img" aria-label={`${account.name || "用户"}的头像`}>
    {src && failedSrc !== src
      ? <Image src={src} alt="" width={96} height={96} unoptimized onError={() => setFailedSrc(src)} />
      : <span aria-hidden="true">{initial}</span>}
    {account.is_admin && <Crown size={14} className="avatar-crown" aria-hidden="true" />}
  </span>;
}
