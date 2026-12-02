/**
 * Inicialización del cliente Supabase y capa de acceso a datos (lectura/escritura y realtime).
 * Requiere que el SDK global `supabase` (@supabase/supabase-js@2) se cargue antes de este archivo.
 */

const SUPABASE_URL = "https://euagegivizyfweymdiaa.supabase.co";
const SUPABASE_ANON = "sb_publishable__O5ZZXX9L8Vp4JmAIT6vdQ_pUvVxaa5";
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON);

function assertValidRecordId(id, label) {
  if (id === null || id === undefined || String(id).trim() === '') {
    throw new Error(`Identificador inválido para ${label}.`);
  }
  return String(id).trim();
}

/**
 * Obtiene los proyectos registrados, opcionalmente ordenados por código.
 * @param {boolean} [ordered=false]
 */
async function dbFetchProjects(ordered = false) {
  const query = supabaseClient.from('projects').select('*');
  return ordered ? query.order('code', { ascending: true }) : query;
}

/**
 * Busca el registro del administrador ('Admin') ignorando mayúsculas/minúsculas.
 */
async function dbFindAdminProject() {
  return supabaseClient.from('projects').select('*').ilike('code', 'Admin').maybeSingle();
}

/**
 * Crea un nuevo proyecto / cuenta de cliente.
 * @param {Object} payload
 */
async function dbCreateProject(payload) {
  if (!payload || typeof payload !== 'object') {
    return { data: null, error: new Error('Payload de proyecto inválido.') };
  }
  return supabaseClient.from('projects').insert([payload]);
}

/**
 * Actualiza un proyecto existente por ID.
 * @param {string} projectId
 * @param {Object} payload
 */
async function dbUpdateProject(projectId, payload) {
  const safeId = assertValidRecordId(projectId, 'proyecto');
  return supabaseClient.from('projects').update(payload).eq('id', safeId);
}

/**
 * Elimina un proyecto existente por ID.
 * @param {string} projectId
 */
async function dbDeleteProject(projectId) {
  const safeId = assertValidRecordId(projectId, 'proyecto');
  return supabaseClient.from('projects').delete().eq('id', safeId);
}

/**
 * Carga en paralelo informes diarios (con imágenes), auditoría y documentos de una obra.
 * @param {string} projectId
 */
async function dbFetchActiveProjectData(projectId) {
  const safeId = assertValidRecordId(projectId, 'proyecto');
  const [reportsRes, auditsRes, docsRes] = await Promise.all([
    supabaseClient
      .from('daily_reports')
      .select(`*, report_images(*)`)
      .eq('project_id', safeId)
      .order('report_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabaseClient
      .from('project_audit_logs')
      .select('*')
      .eq('project_id', safeId)
      .in('action_type', ['nuevo_informe', 'nuevo_documento'])
      .order('log_date', { ascending: false }),
    supabaseClient
      .from('project_documents')
      .select('*')
      .eq('project_id', safeId)
      .order('uploaded_at', { ascending: false })
  ]);

  return { reportsRes, auditsRes, docsRes };
}

/**
 * Actualiza un informe diario por ID (título, descripción, visto, comentarios, etc.).
 * @param {string} reportId
 * @param {Object} payload
 */
async function dbUpdateDailyReport(reportId, payload) {
  const safeId = assertValidRecordId(reportId, 'informe');
  return supabaseClient.from('daily_reports').update(payload).eq('id', safeId);
}

/**
 * Crea un informe diario y devuelve la fila creada.
 * @param {Object} payload
 */
async function dbCreateDailyReport(payload) {
  if (!payload || typeof payload !== 'object') {
    return { data: null, error: new Error('Payload de informe inválido.') };
  }
  return supabaseClient.from('daily_reports').insert([payload]).select().single();
}

/**
 * Elimina un informe diario por ID.
 * @param {string} reportId
 */
async function dbDeleteDailyReport(reportId) {
  const safeId = assertValidRecordId(reportId, 'informe');
  return supabaseClient.from('daily_reports').delete().eq('id', safeId);
}

/**
 * Inserta imágenes asociadas a un informe en `report_images`.
 * @param {Array<Object>} images
 */
async function dbInsertReportImages(images) {
  if (!Array.isArray(images) || images.length === 0) return { data: null, error: null };
  return supabaseClient.from('report_images').insert(images);
}

/**
 * Elimina imágenes de `report_images` por arreglo de IDs.
 * @param {Array<string>} imageIds
 */
async function dbDeleteReportImages(imageIds) {
  if (!Array.isArray(imageIds) || imageIds.length === 0) return { data: null, error: null };
  return supabaseClient.from('report_images').delete().in('id', imageIds);
}

/**
 * Registra una entrada en la bitácora de auditoría del proyecto.
 * @param {Object} payload
 */
async function dbInsertAuditLog(payload) {
  if (!payload || typeof payload !== 'object') {
    return { data: null, error: new Error('Payload de bitácora inválido.') };
  }
  return supabaseClient.from('project_audit_logs').insert([payload]);
}

/**
 * Actualiza un documento PDF del proyecto por ID.
 * @param {string} docId
 * @param {Object} payload
 */
async function dbUpdateProjectDocument(docId, payload) {
  const safeId = assertValidRecordId(docId, 'documento');
  return supabaseClient.from('project_documents').update(payload).eq('id', safeId);
}

/**
 * Crea un nuevo documento PDF del proyecto.
 * @param {Object} payload
 */
async function dbCreateProjectDocument(payload) {
  if (!payload || typeof payload !== 'object') {
    return { data: null, error: new Error('Payload de documento inválido.') };
  }
  return supabaseClient.from('project_documents').insert([payload]);
}

/**
 * Elimina un documento PDF del proyecto por ID.
 * @param {string} docId
 */
async function dbDeleteProjectDocument(docId) {
  const safeId = assertValidRecordId(docId, 'documento');
  return supabaseClient.from('project_documents').delete().eq('id', safeId);
}

/**
 * Suscribe el canal Realtime para proyectos, informes, auditoría y documentos.
 * @param {{ onProjectsChange: Function, onProjectDataChange: Function }} handlers
 */
function dbSubscribeRealtime({ onProjectsChange, onProjectDataChange }) {
  return supabaseClient.channel('realtime_obra_v8')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => {
      if (typeof onProjectsChange === 'function') onProjectsChange();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_reports' }, () => {
      if (typeof onProjectDataChange === 'function') onProjectDataChange();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'project_audit_logs' }, () => {
      if (typeof onProjectDataChange === 'function') onProjectDataChange();
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'project_documents' }, () => {
      if (typeof onProjectDataChange === 'function') onProjectDataChange();
    })
    .subscribe();
}
