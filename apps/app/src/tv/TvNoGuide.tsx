import { m } from "@slipstream/i18n";
import { useState } from "react";
import { useSetup } from "../data/hooks.ts";
import { newSourceHref } from "../routes.ts";
import { FocusButton } from "../ui/FocusButton.tsx";
import { PhoneHandoff } from "./PhoneHandoff.tsx";
import { TvStatus } from "./TvStatus.tsx";

/** The TV guide without a programme: without a source, an admin gets to add one on the phone. */
export const TvNoGuide = () => {
  const setup = useSetup();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <TvStatus
        current="guide"
        title={m.guide_empty()}
        action={
          setup.noSource && setup.mayAdd ? (
            <FocusButton
              label={m.home_add_source()}
              preferredFocus={!adding}
              onPress={() => setAdding(true)}
            />
          ) : undefined
        }
      />
      {adding ? (
        <PhoneHandoff
          title={m.home_add_source()}
          path={newSourceHref}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </>
  );
};
