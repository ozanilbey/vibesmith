// Created by create-claude-app for decision ds.storybook=storybook. See DECISIONS.md.
// Global story setup: loads the app's Tailwind tokens so components render as they do in the app.
// Toggle the `dark` class on the preview body to view the dark scheme.
import type { Preview } from "@storybook/nextjs-vite";
import "../app/globals.css";

const preview: Preview = {
  parameters: {
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    backgrounds: { disable: true },
  },
};

export default preview;
