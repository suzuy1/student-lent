"use client";

import { Suspense, use } from "react";
import ProfileView from "@/components/ProfileView";

export default function OtherStudentProfilePage({
  params,
}: {
  params: Promise<{ nim: string }>;
}) {
  const { nim } = use(params);
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <ProfileView targetNim={nim} />
    </Suspense>
  );
}