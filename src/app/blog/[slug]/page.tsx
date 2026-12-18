import BlogPostPage from "./View";

// Static export: this page is built once, as a template at "slug" = "_". The server's .htaccess serves
// it for every address of this kind, and the page reads the real slug from the address bar.
export function generateStaticParams() {
  return [{ slug: "_" }];
}

export default function Page() {
  return <BlogPostPage />;
}
