export function isGunlineEndOfMission(command) {
  return command?.endOfMission === true;
}

export function getGunlineEndOfMissionUiState(command) {
  const active = isGunlineEndOfMission(command);
  return {
    active,
    blocksScreen: false,
    canViewRecord: true,
    canMutateStatus: !active,
    showStatusControls: !active,
  };
}

export function isGunlineEndOfMissionError(error) {
  return error?.response?.data?.code === 'GUNLINE_END_OF_MISSION';
}
