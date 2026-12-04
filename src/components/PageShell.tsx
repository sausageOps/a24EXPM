import { getProductionsByCategory } from '../lib/productions';
import { getCategories } from '../data/siteConfig';
import type { ResolvedRoute } from '../lib/router';
import { Navbar } from './Navbar';
import { TrailerLightbox } from './TrailerLightbox';
import { DiscGalleryMain } from './DiscGalleryMain';
import { ProductionMain } from './ProductionMain';
import { NotFoundMain } from './NotFoundMain';

interface PageShellProps {
  route: ResolvedRoute;
}

export function PageShell({ route }: PageShellProps) {
  const category = route.kind === 'category' ? route.category : undefined;
  return (
    <div className="page-wrapper">
      <div className="global-styles">
        <div className="global-css w-embed"></div>
      </div>
      <div data-transition-wrap="" className="transition">
        <div data-transition-dark="" className="transition__dark"></div>
      </div>
      <div data-grain-animate="true" className="grain"></div>
      <Navbar routeKind={route.kind} categoryId={route.kind === 'category' ? route.category.id : route.kind === 'production' ? getCategories().find((item) => item.contentCategory === route.production.category)?.id : undefined} />
      <TrailerLightbox />
      {category && <DiscGalleryMain namespace={category.namespace} heading={category.heading} caption={category.label} items={getProductionsByCategory(category.contentCategory)} />}
      {route.kind === 'production' && <ProductionMain production={route.production} />}
      {route.kind === 'not-found' && <NotFoundMain />}
    </div>
  );
}
