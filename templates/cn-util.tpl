// Created by create-claude-app for decision ds.components. See DECISIONS.md.
// Merges class names and resolves Tailwind conflicts (the last utility wins). Use it in every
// component that accepts a className prop.
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
