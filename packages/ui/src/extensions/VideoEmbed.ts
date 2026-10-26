import { Node, mergeAttributes } from "@tiptap/core";

// ---------------------------------------------------------------------------
// VideoEmbed - custom TipTap node for YouTube / Vimeo embeds
// ---------------------------------------------------------------------------

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    videoEmbed: {
      setVideoEmbed: (url: string) => ReturnType;
    };
  }
}

export function toEmbedUrl(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl.trim());

    if (
      url.hostname === "www.youtube.com" ||
      url.hostname === "youtube.com" ||
      url.hostname === "youtu.be"
    ) {
      let videoId: string | null = null;

      if (url.hostname === "youtu.be") {
        videoId = url.pathname.replace(/^\//, "");
      } else {
        videoId = url.searchParams.get("v");
      }

      if (!videoId) return null;
      return `https://www.youtube-nocookie.com/embed/${videoId}`;
    }

    if (url.hostname === "www.youtube-nocookie.com") {
      const videoId = url.pathname.match(/^\/embed\/([\w-]+)$/)?.[1];
      return videoId ? `https://www.youtube-nocookie.com/embed/${videoId}` : null;
    }

    if (url.hostname === "vimeo.com" || url.hostname === "www.vimeo.com") {
      const videoId = url.pathname.replace(/^\//, "");
      if (!videoId) return null;
      return `https://player.vimeo.com/video/${videoId}`;
    }

    if (url.hostname === "player.vimeo.com") {
      const videoId = url.pathname.match(/^\/video\/(\d+)$/)?.[1];
      return videoId ? `https://player.vimeo.com/video/${videoId}` : null;
    }

    return null;
  } catch {
    return null;
  }
}

export const VideoEmbed = Node.create({
  name: "videoEmbed",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (element) => {
          const src = element.getAttribute("src");
          return src ? toEmbedUrl(src) : null;
        },
        renderHTML: (attributes) => ({
          src: typeof attributes.src === "string" ? toEmbedUrl(attributes.src) : null,
        }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "iframe[data-type='video-embed']",
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      { class: "video-embed-wrapper" },
      [
        "iframe",
        mergeAttributes(
          {
            "data-type": "video-embed",
            frameborder: "0",
            allowfullscreen: "true",
            allow:
              "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
            width: "100%",
            height: "315",
          },
          HTMLAttributes,
        ),
      ],
    ];
  },

  addCommands() {
    return {
      setVideoEmbed:
        (url: string) =>
        ({ commands }) => {
          const embedUrl = toEmbedUrl(url);
          if (!embedUrl) return false;

          return commands.insertContent({
            type: this.name,
            attrs: { src: embedUrl },
          });
        },
    };
  },
});
