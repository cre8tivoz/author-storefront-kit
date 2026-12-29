import harbourLetters from "@/assets/covers/harbour-letters.jpg";
import redClayRoad from "@/assets/covers/red-clay-road.jpg";
import tidalEssay from "@/assets/covers/tidal-essay.jpg";
import authorPortrait from "@/assets/portraits/author-portrait.jpg";
import type { ImageMetadata } from "astro";

const covers: Record<string, ImageMetadata> = {
  "harbour-letters": harbourLetters,
  "red-clay-road": redClayRoad,
  "tidal-essay": tidalEssay
};

export function getCoverImage(slug: string): ImageMetadata | undefined {
  return covers[slug];
}

export function getAuthorPortrait(): ImageMetadata {
  return authorPortrait;
}
