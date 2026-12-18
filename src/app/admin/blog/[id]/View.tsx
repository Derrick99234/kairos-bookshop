"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import BlogEditor, { type Post } from "@/components/admin/BlogEditor";
import { api, Empty, Spinner } from "@/components/admin/ui";
import { usePathParam } from "@/lib/usePathParam";

export default function EditPostPage() {
  const id = usePathParam(2);
  const [post, setPost] = useState<Post | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => { if (!id) return; api<Post>(`/api/admin/blog/${id}`).then(setPost).catch(() => setMissing(true)); }, [id]);

  if (missing) return <Empty icon="search_off" title="Post not found"><Link href="/admin/blog" className="text-primary font-semibold">Back to the blog</Link></Empty>;
  if (!post) return <Spinner />;
  return <BlogEditor key={post.id} post={post} />;
}
