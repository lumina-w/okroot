import { join } from "node:path";
import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  // Storybook runs from the package root; the path standard allows no '..'.
  stories: [join(process.cwd(), "src/**/*.stories.@(ts|tsx)")],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  framework: { name: "@storybook/react-vite", options: {} },
  core: { disableTelemetry: true },
};

export default config;
