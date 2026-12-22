// V2 runs on replica-set startup. The marker is committed with the backfill.
export async function migrate(db, transaction) {
  const migrations = db.collection('migrations');
  const id = '2.0.0-void-unplayed';
  if (await migrations.findOne({ _id: id })) return;
  await transaction(async (session) => {
    if (await migrations.findOne({ _id: id }, { session })) return;
    const { value: s } = await db.collection('matches').findOne({ _id: 'demo' }, { session });
    const ended = [{ cycleId: { $lt: s.cycleId } }, { cycleId: s.cycleId, innings: { $lt: s.innings } }];
    if (s.frame.ended) ended.push({ cycleId: s.cycleId, innings: s.innings });
    const result = await db
      .collection('predictions')
      .updateMany(
        { matchId: 'demo', points: null, $or: ended },
        { $set: { points: 0, status: 'void' } },
        { session }
      );
    await migrations.updateOne(
      { _id: id },
      { $set: { at: new Date(), voided: result.modifiedCount } },
      { session, upsert: true }
    );
  });
}
