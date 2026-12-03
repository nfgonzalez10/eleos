import "server-only";

const MODEL = "gpt-4.1-mini";

const ALLOWED_IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "gif", "webp"];

export type ImageInput = {
  id: string;
  imageUrl: string;
  altText: string;
  titleText: string;
  type: string;
};
export type ImageOutput = { id: string; altText: string; titleText: string };

const schema = {
  name: "image_texts",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["images"],
    properties: {
      images: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "altText", "titleText", "type"],
          properties: {
            id: { type: "string" },
            altText: { type: "string" },
            titleText: { type: "string" },
            type: { type: "string" },
          },
        },
      },
    },
  },
};

export async function generateImageTexts(
  images: ImageInput[],
  keywords: string[],
  siteUrl: string,
): Promise<ImageOutput[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");

  const content: unknown[] = [
    {
      type: "text",
      text:
        "Create a proper altText and titleText for each image below. " +
        "altText: a concise, factual description of the image for accessibility (max 125 characters). " +
        "titleText: a short, natural title for the image (max 60 characters). " +
        "Weave in the site keywords only where they genuinely fit; never keyword-stuff. " +
        "Use the existing altText/titleText only as context. Return one entry per image, using the same id.\n" +
        "Include the keywords naturally in the altText/titleText where appropriate, no forcing the keywords.\n" +
        `Navigates to the site to get context for the images ${siteUrl}.\n` +
        `Site keywords: ${keywords.length ? keywords.join(", ") : "(none)"}`,
    },
  ];
  for (const img of images) {
    content.push({
      type: "text",
      text: JSON.stringify({
        id: img.id,
        imageUrl: img.imageUrl,
        altText: img.altText,
        titleText: img.titleText,
        type: img.type,
      }),
    });
    if (ALLOWED_IMAGE_EXTENSIONS.includes(img.type.toLowerCase())) {
      content.push({ type: "image_url", image_url: { url: img.imageUrl } });
    }
  }

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        {
          role: "system",
          content:
            "You are an SEO and accessibility specialist writing image alt and title text.",
        },
        { role: "user", content },
      ],
      response_format: { type: "json_schema", json_schema: schema },
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(
      `OpenAI request failed (${res.status}): ${detail.slice(0, 300)}`,
    );
  }
  const json = await res.json();
  const parsed = JSON.parse(json.choices?.[0]?.message?.content ?? "{}") as {
    images?: ImageOutput[];
  };
  return parsed.images ?? [];
}
