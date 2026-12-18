import { Suspense, lazy } from "react";
import { LazyMotion, domAnimation } from "framer-motion";
import { BrowserRouter, Routes, Route, Outlet } from "react-router-dom";
import { ThemeProvider } from "@/hooks/use-theme";
import { ContentProvider, useDocumentMeta } from "@/content/ContentProvider";
import Index from "@/pages/Index";

// Só se descarrega o que cada página precisa: o painel, a página de projeto e o 404 ficam à parte.
const AdminApp = lazy(() => import("@/admin/AdminApp"));
const ProjectDetail = lazy(() => import("@/pages/ProjectDetail"));
const NotFound = lazy(() => import("@/pages/NotFound"));

const DocumentMeta = () => {
  useDocumentMeta();
  return null;
};

/** Páginas públicas: todas leem o conteúdo editável. */
const PublicLayout = () => (
  <ContentProvider>
    <DocumentMeta />
    <Suspense fallback={<div className="min-h-screen bg-background" aria-hidden="true" />}>
      <Outlet />
    </Suspense>
  </ContentProvider>
);

const AdminFallback = () => (
  <div className="min-h-screen bg-background flex items-center justify-center" role="status">
    <div className="h-10 w-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
    <span className="sr-only">A carregar…</span>
  </div>
);

const App = () => (
  <ThemeProvider>
    {/* Só as animações usadas (o pacote completo é maior); "strict" avisa se alguém usar <motion.*>. */}
    <LazyMotion features={domAnimation} strict>
    <BrowserRouter>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Index />} />
          <Route path="/project/:id" element={<ProjectDetail />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        {/* Entrada escondida: não há nenhuma ligação para aqui no site. */}
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<AdminFallback />}>
              <AdminApp />
            </Suspense>
          }
        />
      </Routes>
    </BrowserRouter>
    </LazyMotion>
  </ThemeProvider>
);

export default App;
