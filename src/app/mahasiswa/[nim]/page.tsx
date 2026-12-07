"use client";

import { Suspense, use } from "react";
import ProfileView from "@/components/ProfileView";

function StudentProfileByNim({
  params,
}: {
  params: Promise<{ nim: string }>;
}) {
  const { nim } = use(params);
  return <ProfileView targetNim={nim} />;
}

export default function OtherStudentProfilePage({
  params,
}: {
  params: Promise<{ nim: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <StudentProfileByNim params={params} />
    </Suspense>
  );
}
