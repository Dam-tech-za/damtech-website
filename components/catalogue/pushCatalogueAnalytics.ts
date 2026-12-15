import { pushDataLayerEvent } from "@/lib/analytics/events";
import {
  metaEventForDataLayer,
  metaParamsFromCatalogueItem,
  trackMetaEvent,
} from "@/lib/analytics/meta-pixel";
import {
  buildCatalogueAnalyticsPayload,
  type CatalogueAnalyticsItem,
} from "@/lib/catalogue/analytics";

export function pushCatalogueAnalytics(
  event: string,
  item: CatalogueAnalyticsItem,
  extra: Record<string, unknown> = {},
) {
  if (typeof window === "undefined") return;
  pushDataLayerEvent(event, {
    ...buildCatalogueAnalyticsPayload(event, item),
    ...extra,
  });
  const meta = metaEventForDataLayer(event);
  if (meta) {
    trackMetaEvent(
      meta.name,
      meta.useItemParams ? metaParamsFromCatalogueItem(item) : {},
    );
  }
}
