import { useEffect, useRef } from 'react';
import { PageShell } from './components/PageShell';
import { resolveRoute, syncDocumentMetadata } from './lib/router';
import { bootstrapExperience } from './runtime/bootstrapEngine';
import { installMobileGalleryPanelFlow } from './runtime/mobileGalleryPanelFlow';

export default function App() {
  const initialRouteRef = useRef(
    resolveRoute(typeof window !== 'undefined' ? window.location.pathname : '/')
  );

  useEffect(() => {
    syncDocumentMetadata(initialRouteRef.current);
    bootstrapExperience();
    installMobileGalleryPanelFlow();
  }, []);

  return <PageShell route={initialRouteRef.current} />;
}
