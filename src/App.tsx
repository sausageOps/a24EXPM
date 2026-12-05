import { useEffect, useRef } from 'react';
import { PageShell } from './components/PageShell';
import { resolveRoute, syncDocumentMetadata } from './lib/router';
import { bootstrapExperience } from './runtime/bootstrapEngine';
import { installMobileReviewRail } from './runtime/mobileReviewRail';

export default function App() {
  const initialRouteRef = useRef(
    resolveRoute(typeof window !== 'undefined' ? window.location.pathname : '/')
  );

  useEffect(() => {
    syncDocumentMetadata(initialRouteRef.current);
    installMobileReviewRail();
    bootstrapExperience();
  }, []);

  return <PageShell route={initialRouteRef.current} />;
}
