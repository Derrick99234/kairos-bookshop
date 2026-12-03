"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import BlogEditor, { type Post } from "@/components/admin/BlogEditor";
import { api, Empty, Spinner } from "@/components/admin/ui";

export default function EditPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [post, setPost] = useState<Post | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => { api<Post>(`/api/admin/blog/${id}`).then(setPost).catch(() => setMissing(true)); }, [id]);

  if (missing) return <Empty icon="search_off" title="Post not found"><Link href="/admin/blog" className="text-primary font-semibold">Back to the blog</Link></Empty>;
  if (!post) return <Spinner />;
  return <BlogEditor key={post.id} post={post} />;
}
