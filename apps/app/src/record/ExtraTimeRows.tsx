import type { Padding } from "@slipstream/domain";
import { formatters, m } from "@slipstream/i18n";
import { useState } from "react";
import { Pressable, Text, type TVRemoteEvent, useTVEventHandler, View } from "react-native";
import { useTheme } from "../theme/theme.ts";
import { readPress } from "../tv/guide/remote.ts";
import { Icon, type IconName } from "../ui/Icon.tsx";
import { OptionRow } from "../ui/OptionRow.tsx";
import { type PaddingSide, stepPadding } from "./record-options.ts";

/** One arrow of a stepper; on phone a touch target of its own, on TV only a glyph. */
const StepArrow = ({
  icon,
  label,
  color,
  onPress,
}: {
  readonly icon: IconName;
  readonly label: string;
  readonly color: string;
  readonly onPress: (() => void) | undefined;
}) => {
  const { em } = useTheme();
  if (onPress === undefined) return <Icon name={icon} size={em} color={color} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={0.6 * em}
      onPress={onPress}
      style={{ padding: 0.3 * em }}
    >
      <Icon name={icon} size={1.2 * em} color={color} />
    </Pressable>
  );
};

/**
 * A padding stepper value: "◀ 2 min ▶". On TV left and right move it and the arrows light up
 * while its row has focus; on phone the arrows are buttons.
 */
const Stepper = ({
  minutes,
  active,
  onStep,
}: {
  readonly minutes: number;
  readonly active: boolean;
  /** Phone only: the arrows' presses. */
  readonly onStep: ((direction: 1 | -1) => void) | undefined;
}) => {
  const { colors, em, fonts } = useTheme();
  const color = active ? colors.onBrand : colors.fg2;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 0.4 * em }}>
      <StepArrow
        icon="back"
        label={m.record_padding_less()}
        color={color}
        onPress={onStep === undefined ? undefined : () => onStep(-1)}
      />
      <Text
        style={{
          fontFamily: fonts.fMonoSemiBold,
          fontSize: 1.05 * em,
          color,
          minWidth: 4.5 * em,
          textAlign: "center",
        }}
      >
        {formatters().duration(minutes * 60)}
      </Text>
      <StepArrow
        icon="fwd"
        label={m.record_padding_more()}
        color={color}
        onPress={onStep === undefined ? undefined : () => onStep(1)}
      />
    </View>
  );
};

/**
 * The extra time of a recording as two rows, Start early and End late, in the record sheet and a
 * scheduled recording's own. On TV left and right change the focused row; native focus stays on it.
 */
export const ExtraTimeRows = ({
  padding,
  onChange,
}: {
  readonly padding: Padding;
  readonly onChange: (padding: Padding) => void;
}) => {
  const { isTV } = useTheme();
  const [side, setSide] = useState<PaddingSide | undefined>(undefined);
  const step = (which: PaddingSide, direction: 1 | -1) =>
    onChange(stepPadding(padding, which, direction));
  const onRemote = (event: TVRemoteEvent) => {
    const press = readPress(event);
    if (side === undefined || press?.phase !== "down") return;
    if (press.key === "left") step(side, -1);
    if (press.key === "right") step(side, 1);
  };
  useTVEventHandler(onRemote);
  const row = (which: PaddingSide, title: string) => (
    <OptionRow
      icon="clock"
      title={title}
      onFocus={() => setSide(which)}
      onBlur={() => setSide((current) => (current === which ? undefined : current))}
      onPress={() => step(which, 1)}
    >
      <Stepper
        minutes={padding[which]}
        active={side === which}
        onStep={isTV ? undefined : (direction) => step(which, direction)}
      />
    </OptionRow>
  );
  return (
    <>
      {row("beforeMinutes", m.padding_before())}
      {row("afterMinutes", m.padding_after())}
    </>
  );
};
