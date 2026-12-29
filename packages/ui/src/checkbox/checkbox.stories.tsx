import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { fn } from "storybook/test";
import { Checkbox } from "./checkbox.component";

const meta = {
  component: Checkbox,
  args: {
    label: "Cafe",
    name: "type",
    value: "cafe",
    onChange: fn(),
  },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Checked: Story = { args: { defaultChecked: true } };
export const Disabled: Story = {
  args: { disabled: true, defaultChecked: true },
};
export const WithHelp: Story = {
  args: { helpText: "Include cafes in the results." },
};
export const Invalid: Story = {
  args: { required: true, error: "Select this option to continue." },
};
export const Controlled: Story = {
  render: function ControlledStory(args) {
    const [checked, setChecked] = useState(false);
    return (
      <Checkbox
        {...args}
        checked={checked}
        onChange={(event) => {
          args.onChange?.(event);
          setChecked(event.target.checked);
        }}
      />
    );
  },
};
export const Group: Story = {
  render: () => (
    <fieldset>
      <legend>Shop type</legend>
      <Checkbox label="Cafe" name="type" value="cafe" />
      <Checkbox label="Bakery" name="type" value="bakery" />
    </fieldset>
  ),
};
export const AccessibleNameOnly: Story = {
  render: () => <Checkbox aria-label="Monday closed" />,
};
