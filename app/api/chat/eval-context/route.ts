import { getConfig } from "@/lib/business/config";
import { getCatalogue, getKnowledge } from "@/lib/business/knowledge";
import { isEvalRequest } from "@/lib/chat/eval-key";

// POST /api/chat/eval-context: development only (Chat-roadmap C7).
// Gives the eval judge the same rendered catalogue and knowledge Mila sees,
// so the eval script doesn't re-implement the placeholder rendering.
// 404 in production and without the eval key. POST, so it is never prerendered.

export async function POST(request: Request) {
  if (!isEvalRequest(request)) return new Response(null, { status: 404 });

  const { business, bot, shop } = getConfig();
  return Response.json(
    {
      business: business.name,
      bot: bot.name,
      maxQuantityPerLine: shop.maxQuantityPerLine,
      catalogue: getCatalogue(),
      knowledge: getKnowledge(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
