// The ArtCraft (v0.41.1) app catalogue, mapped onto Witness Craft.
// `live` apps run on Kie / Gemini today; `porting` apps are being brought over
// from the ArtCraft desktop source and show a placeholder until then.
import type { Kind } from "./pricing";

export type AppId =
  | "IMAGE" | "VIDEO" | "EDIT" | "REMOVE_BACKGROUND" | "ANGLES"
  | "AUDIO" | "IMAGE_TO_3D_OBJECT" | "IMAGE_TO_3D_WORLD" | "VIDEO_FRAME_EXTRACTOR"
  | "STORYBOARD" | "MOODBOARD" | "BACKGROUND_CHANGE" | "VIDEO_EDITOR" | "STAGE_2D" | "STAGE_3D";

export type CraftApp = {
  id: AppId;
  slug: string;
  code: string; // two-letter rail code, Witness style
  label: string;
  description: string;
  group: "Create" | "Edit" | "Stage";
  status: "live" | "porting";
  badge?: "NEW" | "BETA";
  /** Which model shelf the prompt box shows. */
  kind?: Kind;
  /** Lock the app to one model (e.g. background removal). */
  fixedModel?: string;
  needsImage?: boolean;
};

export const APPS: CraftApp[] = [
  { id: "IMAGE", slug: "image", code: "IM", label: "Create Image", description: "Generate images from a prompt across Kie and Gemini models.", group: "Create", status: "live", kind: "image" },
  { id: "VIDEO", slug: "video", code: "VD", label: "Create Video", description: "Text or image to video with Kling, Wan, Seedance, Runway and Veo.", group: "Create", status: "live", kind: "video" },
  { id: "AUDIO", slug: "audio", code: "AU", label: "Create Audio", description: "Generate music and sound effects.", group: "Create", status: "porting" },
  { id: "IMAGE_TO_3D_OBJECT", slug: "image-to-3d-object", code: "3O", label: "Image to 3D Object", description: "Convert references into textured assets.", group: "Create", status: "porting" },
  { id: "IMAGE_TO_3D_WORLD", slug: "image-to-3d-world", code: "3W", label: "Image to 3D World", description: "Turn mood boards into explorable worlds.", group: "Create", status: "porting" },

  { id: "EDIT", slug: "edit", code: "ED", label: "Edit Image", description: "Describe a change and apply it to your image (Kontext, Qwen, Nano Banana).", group: "Edit", status: "live", kind: "edit", needsImage: true },
  { id: "REMOVE_BACKGROUND", slug: "remove-background", code: "BG", label: "Remove Background", description: "Isolate the subject as a clean cut-out.", group: "Edit", status: "live", kind: "edit", fixedModel: "recraft-remove-bg", needsImage: true },
  { id: "ANGLES", slug: "angles", code: "AN", label: "Angles", description: "Generate new camera angles from a single photo.", group: "Edit", status: "live", kind: "edit", needsImage: true, badge: "NEW" },
  { id: "VIDEO_FRAME_EXTRACTOR", slug: "frame-extractor", code: "FX", label: "Video Frame Extractor", description: "Extract frames from video.", group: "Edit", status: "porting" },
  { id: "BACKGROUND_CHANGE", slug: "background-change", code: "BC", label: "Background Change", description: "Swap the backdrop of a video using a reference image.", group: "Edit", status: "porting", badge: "NEW" },

  { id: "STORYBOARD", slug: "storyboard", code: "SB", label: "Storyboard", description: "Plan your shots with a visual storyboard.", group: "Stage", status: "porting", badge: "NEW" },
  { id: "MOODBOARD", slug: "moodboard", code: "MB", label: "Moodboard", description: "Collect references and steer generations from a board.", group: "Stage", status: "porting", badge: "BETA" },
  { id: "VIDEO_EDITOR", slug: "video-editor", code: "VE", label: "Video Editor", description: "Edit and assemble videos on a timeline.", group: "Stage", status: "porting", badge: "BETA" },
  { id: "STAGE_2D", slug: "image-editor", code: "2D", label: "Image Editor", description: "Layered 2D canvas with masks and inpainting.", group: "Stage", status: "porting" },
  { id: "STAGE_3D", slug: "3d-stage", code: "3D", label: "3D Stage", description: "Block scenes, pose characters and frame cameras in 3D.", group: "Stage", status: "porting" },
];

export const APP_BY_SLUG: Record<string, CraftApp> = Object.fromEntries(APPS.map((a) => [a.slug, a]));

/** ArtCraft's Angles presets, turned into edit prompts. */
export const ANGLE_PRESETS = [
  { id: "front", label: "Front", prompt: "Same subject and scene, camera moved to a straight-on front view at eye level." },
  { id: "front34", label: "Front 3/4", prompt: "Same subject and scene, camera orbited to a front three-quarter view." },
  { id: "side", label: "Side", prompt: "Same subject and scene, camera orbited 90 degrees to a clean side profile view." },
  { id: "rear34", label: "Rear 3/4", prompt: "Same subject and scene, camera orbited to a rear three-quarter view." },
  { id: "rear", label: "Rear", prompt: "Same subject and scene, camera moved behind the subject to a rear view." },
  { id: "top", label: "Top-down", prompt: "Same subject and scene, camera raised to a top-down overhead view." },
  { id: "low", label: "Low angle", prompt: "Same subject and scene, camera lowered to a dramatic low angle looking up." },
  { id: "close", label: "Close-up", prompt: "Same subject and scene, camera pushed in to a tight close-up." },
];
