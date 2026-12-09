import { collection, query, where, getDocs, writeBatch } from 'firebase/firestore';
import { db } from '../config/firebase';

const MAX_BATCH_OPS = 450;

const deleteRefsInChunks = async (docRefs) => {
  let deleted = 0;
  for (let i = 0; i < docRefs.length; i += MAX_BATCH_OPS) {
    const chunk = docRefs.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(db);
    chunk.forEach((ref) => batch.delete(ref));
    await batch.commit();
    deleted += chunk.length;
  }
  return deleted;
};

/**
 * Purges all records flagged with `es_simulado === true` across the 5 pilot collections
 * using writeBatch chunks <= 450 ops, leaving Planta 1 real data untouched (SPEC §4.9).
 */
export const purgeSimulatedData = async (tenantId) => {
  if (!tenantId) throw new Error('tenantId requerido para purgar datos simulados.');

  const subcollections = [
    'inventario_metrologico',
    'herramientas_mano',
    'prestamos',
    'funcionarios'
  ];

  const byCollection = {};
  let deletedTotal = 0;

  for (const sub of subcollections) {
    const q = query(
      collection(db, 'tenants', tenantId, sub),
      where('es_simulado', '==', true)
    );
    const snap = await getDocs(q);
    const refs = snap.docs.map((d) => d.ref);
    const count = await deleteRefsInChunks(refs);
    byCollection[sub] = count;
    deletedTotal += count;
  }

  const actQuery = query(
    collection(db, 'activities'),
    where('tenantId', '==', tenantId),
    where('es_simulado', '==', true)
  );
  const actSnap = await getDocs(actQuery);
  const actCount = await deleteRefsInChunks(actSnap.docs.map((d) => d.ref));
  byCollection.activities = actCount;
  deletedTotal += actCount;

  return { deletedTotal, byCollection };
};
