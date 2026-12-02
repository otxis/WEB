/**
 * Inicialización del cliente Supabase y capa de acceso a datos (lectura/escritura y realtime).
 * Requiere que el SDK global `supabase` (@supabase/supabase-js@2) se cargue antes de este archivo.
 */

const SUPABASE_URL = "https://euagegivizyfweymdiaa.supabase.co";
const SUPABASE_ANON = "sb_publishable__O5ZZXX9L8Vp4JmAIT6vdQ_pUvVxaa5";
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON);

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
  return supabaseClient.from('projects').insert([payload]);
}

/**
 * Actualiza un proyecto existente por ID.
 * @param {string} projectId
 * @param {Object} payload
 */
async function dbUpdateProject(projectId, payload) {
  return supabaseClient.from('projects').update(payload).eq('id', projectId);
}

/**
 * Elimina un proyecto existente por ID.
 * @param {string} projectId
 */
async function dbDeleteProject(projectId) {
  return supabaseClient.from('projects').delete().eq('id', projectId);
}

/**
 * Carga en paralelo informes diarios (con imágenes), auditoría y documentos de una obra.
 * @param {string} projectId
 */
async function dbFetchActiveProjectData(projectId) {
  const [reportsRes, auditsRes, docsRes] = await Promise.all([
    supabaseClient
      .from('daily_reports')
      .select(`*, report_images(*)`)
      .eq('project_id', projectId)
      .order('report_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabaseClient
      .from('project_audit_logs')
      .select('*')
      .eq('project_id', projectId)
      .in('action_type', ['nuevo_informe', 'nuevo_documento'])
      .order('log_date', { ascending: false }),
    supabaseClient
      .from('project_documents')
      .select('*')
      .eq('project_id', projectId)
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
  return supabaseClient.from('daily_reports').update(payload).eq('id', reportId);
}

/**
 * Crea un informe diario y devuelve la fila creada.
 * @param {Object} payload
 */
async function dbCreateDailyReport(payload) {
  return supabaseClient.from('daily_reports').insert([payload]).select().single();
}

/**
 * Elimina un informe diario por ID.
 * @param {string} reportId
 */
async function dbDeleteDailyReport(reportId) {
  return supabaseClient.from('daily_reports').delete().eq('id', reportId);
}

/**
 * Inserta imágenes asociadas a un informe en `report_images`.
 * @param {Array<Object>} images
 */
async function dbInsertReportImages(images) {
  return supabaseClient.from('report_images').insert(images);
}

/**
 * Elimina imágenes de `report_images` por arreglo de IDs.
 * @param {Array<string>} imageIds
 */
async function dbDeleteReportImages(imageIds) {
  return supabaseClient.from('report_images').delete().in('id', imageIds);
}

/**
 * Registra una entrada en la bitácora de auditoría del proyecto.
 * @param {Object} payload
 */
async function dbInsertAuditLog(payload) {
  return supabaseClient.from('project_audit_logs').insert([payload]);
}

/**
 * Actualiza un documento PDF del proyecto por ID.
 * @param {string} docId
 * @param {Object} payload
 */
async function dbUpdateProjectDocument(docId, payload) {
  return supabaseClient.from('project_documents').update(payload).eq('id', docId);
}

/**
 * Crea un nuevo documento PDF del proyecto.
 * @param {Object} payload
 */
async function dbCreateProjectDocument(payload) {
  return supabaseClient.from('project_documents').insert([payload]);
}

/**
 * Elimina un documento PDF del proyecto por ID.
 * @param {string} docId
 */
async function dbDeleteProjectDocument(docId) {
  return supabaseClient.from('project_documents').delete().eq('id', docId);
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
