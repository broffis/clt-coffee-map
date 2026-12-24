import type { StorybookConfig } from "@storybook/tanstack-react";

const config: StorybookConfig = {
  stories: [
    "../packages/ui/stories/**/*.stories.tsx",
    "../apps/public/stories/**/*.stories.tsx",
    "../apps/admin/stories/**/*.stories.tsx",
  ],
  framework: "@storybook/tanstack-react",
  features: { docgenServer: false },
  typescript: { reactDocgen: false },
};

export default config;
