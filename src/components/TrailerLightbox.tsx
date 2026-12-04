import { SITE_CONFIG } from '../data/siteConfig';

const LIGHTBOX_LABELS = SITE_CONFIG.labels.lightbox;

export function TrailerLightbox() {
  return (
    <div data-trailer-lightbox="" data-trailer-status="not-active" className="trailer-lightbox theme-dark">
      <div data-trailer-strip="top" className="trailer-lightbox__strip"></div>
      <div data-trailer-strip="bottom" className="trailer-lightbox__strip"></div>
      <div data-trailer-canvas="" className="trailer-lightbox__canvas">
        <div data-trailer-plate="" className="trailer-lightbox__plate"></div>
        <div data-trailer-stage="" className="trailer-lightbox__stage">
          <div data-trailer-player="" className="trailer-lightbox__player">
            <div data-trailer-frame="" className="trailer-lightbox__frame">
              <div data-trailer-iframe="" className="trailer-lightbox__iframe"></div>
            </div>
            <div data-trailer-shield="" className="trailer-lightbox__shield"></div>
            <div data-trailer-paused="" className="trailer-lightbox__paused"></div>
            <a data-hover="" data-trailer-unmute="" href="#" className="trailer-lightbox__unmute w-button">
              {LIGHTBOX_LABELS.tapForSound}
            </a>
          </div>
        </div>
        <div data-trailer-ui="" className="trailer-lightbox__ui">
          <div className="trailer-lightbox__top">
            <div
              data-wrap-group="1.25rem"
              data-trailer-meta=""
              data-wrap-flow=""
              className="trailer-lightbox__meta"
            ></div>
            <a data-hover="" data-trailer-close="" href="#" className="trailer-lightbox__ctl w-button">
              {LIGHTBOX_LABELS.close}
            </a>
          </div>
          <div className="trailer-lightbox__bottom">
            <a
              data-hover=""
              data-trailer-control="playpause"
              href="#"
              className="trailer-lightbox__ctl w-button"
            >
              {LIGHTBOX_LABELS.pause}
            </a>
            <p data-trailer-time="" className="trailer-lightbox__time">
              {LIGHTBOX_LABELS.timePlaceholder}
            </p>
            <div data-trailer-timeline="" className="trailer-lightbox__timeline">
              <div className="trailer-lightbox__timeline-rule"></div>
              <div data-trailer-buffer="" className="trailer-lightbox__timeline-buffer"></div>
              <div data-trailer-progress="" className="trailer-lightbox__timeline-progress"></div>
              <div data-trailer-handle="" className="trailer-lightbox__timeline-handle"></div>
            </div>
            <div data-trailer-sound="" className="trailer-lightbox__sound">
              <a data-hover="" data-trailer-control="mute" href="#" className="trailer-lightbox__ctl">
                {LIGHTBOX_LABELS.sound}
              </a>
              <div data-trailer-volume="" className="trailer-lightbox__volume">
                <div className="trailer-lightbox__volume-rule"></div>
                <div data-trailer-volume-level="" className="trailer-lightbox__volume-level"></div>
                <div data-trailer-volume-handle="" className="trailer-lightbox__volume-handle"></div>
              </div>
            </div>
            <a
              data-hover=""
              data-trailer-control="fullscreen"
              href="#"
              className="trailer-lightbox__ctl w-button"
            >
              {LIGHTBOX_LABELS.maximize}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
