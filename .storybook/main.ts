import type { StorybookConfig } from "@storybook/tanstack-react";
import tailwindcss from "@tailwindcss/vite";

const config: StorybookConfig = {
  stories: [
    "../packages/ui/src/**/*.stories.tsx",
    "../apps/public/stories/**/*.stories.tsx",
    "../apps/admin/stories/**/*.stories.tsx",
  ],
  framework: "@storybook/tanstack-react",
  features: { docgenServer: false },
  typescript: { reactDocgen: false },
  viteFinal: (viteConfig) => ({
    ...viteConfig,
    plugins: [...(viteConfig.plugins ?? []), tailwindcss()],
  }),
};

export default config;
