import CheckpointEditorDialog from '../checkpoints/CheckpointEditorDialog';
import CheckpointRouteGuardDialog from '../checkpoints/CheckpointRouteGuardDialog';

export default function CheckpointEditor({
  editor,
  canManageRoutes,
  attendanceControls,
  checkpoints,
  selectedSearchLocation,
  savingCheckpoints,
  setEditor,
  setPendingLocation,
  pendingLocation,
  changeCheckpointLocation,
  handleCheckpointSubmit,
  routeGuard,
  routeBusy,
  setRouteGuard,
  deleteRoutesAndCheckpoint,
  replaceCheckpointAndDelete,
}) {
  return (
    <>
      <CheckpointEditorDialog
        checkpoint={editor}
        allowAttendance={canManageRoutes}
        attendanceControls={attendanceControls.map((control) => ({
          ...control,
          checkpointId:
            checkpoints.find((checkpoint) => String(checkpoint.attendanceControlId) === String(control.id))
              ?.id || null,
        }))}
        locationLabel={!editor?.id ? selectedSearchLocation?.displayName : null}
        saving={savingCheckpoints}
        onClose={() => {
          setEditor(null);
          setPendingLocation(null);
        }}
        onChange={(nextEditor) => {
          setEditor(nextEditor);
          if (pendingLocation)
            setPendingLocation((current) =>
              current ? { ...current, radius: Number(nextEditor.radius) || 50 } : current
            );
        }}
        onChangeLocation={changeCheckpointLocation}
        onSubmit={handleCheckpointSubmit}
      />
      <CheckpointRouteGuardDialog
        checkpoint={routeGuard?.checkpoint}
        routes={routeGuard?.routes || []}
        checkpoints={checkpoints}
        busy={routeBusy || savingCheckpoints}
        onClose={() => setRouteGuard(null)}
        onDeleteRoutes={deleteRoutesAndCheckpoint}
        onReplace={replaceCheckpointAndDelete}
      />
    </>
  );
}
