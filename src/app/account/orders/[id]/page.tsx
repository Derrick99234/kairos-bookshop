import OrderDetailPage from "./View";

// Static export: this page is built once, as a template at "id" = "_". The server's .htaccess serves
// it for every address of this kind, and the page reads the real id from the address bar.
export function generateStaticParams() {
  return [{ id: "_" }];
}

export default function Page() {
  return <OrderDetailPage />;
}
