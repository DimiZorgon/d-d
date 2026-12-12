import { expect, test } from "@playwright/test";
import { useCharacterStore } from "../lib/characterStore";

test("un repos long restaure les slots sans muter l’état précédent", async () => {
  const previousState = useCharacterStore.getState();
  const previousSlots = {
    1: { current: 0, max: 2 },
    2: { current: 1, max: 1 },
  };

  try {
    useCharacterStore.setState({
      id: undefined,
      campaign_id: undefined,
      hp: { current: 4, max: 18 },
      hitDice: { current: 0, max: 4, type: 8 },
      spellSlots: previousSlots,
      resources: [{ id: "bardic", name: "Inspiration", current: 0, max: 3, recharge: "long" }],
      deathSaves: { successes: 1, failures: 2 },
    });

    await useCharacterStore.getState().longRest();

    expect(useCharacterStore.getState().hp.current).toBe(18);
    expect(useCharacterStore.getState().hitDice.current).toBe(2);
    expect(useCharacterStore.getState().spellSlots).toEqual({
      1: { current: 2, max: 2 },
      2: { current: 1, max: 1 },
    });
    expect(previousSlots[1].current).toBe(0);
    expect(useCharacterStore.getState().resources[0].current).toBe(3);
    expect(useCharacterStore.getState().deathSaves).toEqual({ successes: 0, failures: 0 });
  } finally {
    useCharacterStore.setState(previousState);
  }
});

test("un repos court restaure les slots des occultistes et démonistes", async () => {
  const previousState = useCharacterStore.getState();

  try {
    for (const className of ["Occultiste", "Démoniste", "Warlock"]) {
      useCharacterStore.setState({
        id: undefined,
        campaign_id: undefined,
        class: className,
        hitDice: { current: 1, max: 1, type: 8 },
        spellSlots: { 3: { current: 0, max: 2 } },
        resources: [],
      });

      await useCharacterStore.getState().shortRest(0);

      expect(useCharacterStore.getState().spellSlots[3].current).toBe(2);
    }

    useCharacterStore.setState({
      class: "Mage",
      hitDice: { current: 1, max: 1, type: 6 },
      spellSlots: { 1: { current: 0, max: 2 } },
    });
    await useCharacterStore.getState().shortRest(0);
    expect(useCharacterStore.getState().spellSlots[1].current).toBe(0);
  } finally {
    useCharacterStore.setState(previousState);
  }
});

test("un sort consomme le slot sélectionné pour son niveau", async () => {
  const previousState = useCharacterStore.getState();

  try {
    useCharacterStore.setState({
      id: undefined,
      campaign_id: undefined,
      spellSlots: {
        1: { current: 1, max: 1 },
        2: { current: 1, max: 2 },
      },
    });

    await useCharacterStore.getState().castSpell(
      { id: "test-spell", name: "Sort de test", level: 1 },
      2
    );

    expect(useCharacterStore.getState().spellSlots).toEqual({
      1: { current: 1, max: 1 },
      2: { current: 0, max: 2 },
    });
  } finally {
    useCharacterStore.setState(previousState);
  }
});
