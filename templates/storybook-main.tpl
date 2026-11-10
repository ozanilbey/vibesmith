// Created by create-claude-app for decision ds.storybook=storybook. See DECISIONS.md.
// Storybook for Next.js on Vite. Stories live beside their component as
// components/**/*.stories.tsx; every primitive under components/ui has one.
import type { StorybookConfig } from "@storybook/nextjs-vite";

const config: StorybookConfig = {
  framework: { name: "@storybook/nextjs-vite", options: {} },
  stories: ["../components/**/*.stories.tsx"],
  addons: [],
  staticDirs: ["../public"],
};

export default config;
