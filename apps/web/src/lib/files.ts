import { apiClient } from './api-client';
import type {
  ProjectFileDTO,
  CreateFileRequest,
  UpdateFileRequest,
  FileListResponseData,
  UploadAssetInitResponseData,
  UploadedAssetDTO,
} from '@texly/shared';

/**
 * Retrieves the project file tree and main file ID.
 */
export async function fetchFiles(projectId: string): Promise<FileListResponseData> {
  return apiClient.get<FileListResponseData>(`/projects/${projectId}/files`);
}

/**
 * Retrieves metadata for a single file or directory.
 */
export async function fetchFile(projectId: string, fileId: string): Promise<ProjectFileDTO> {
  return apiClient.get<ProjectFileDTO>(`/projects/${projectId}/files/${fileId}`);
}

/**
 * Creates a new folder or text file in the project.
 */
export async function createFile(
  projectId: string,
  data: CreateFileRequest,
): Promise<ProjectFileDTO> {
  return apiClient.post<ProjectFileDTO>(`/projects/${projectId}/files`, data);
}

/**
 * Renames or moves a file or folder.
 */
export async function updateFile(
  projectId: string,
  fileId: string,
  data: UpdateFileRequest,
): Promise<ProjectFileDTO & { affected?: Array<{ id: string; path: string }> }> {
  return apiClient.patch<ProjectFileDTO & { affected?: Array<{ id: string; path: string }> }>(
    `/projects/${projectId}/files/${fileId}`,
    data,
  );
}

/**
 * Soft-deletes a file or directory tree.
 */
export async function deleteFile(projectId: string, fileId: string): Promise<void> {
  return apiClient.delete<void>(`/projects/${projectId}/files/${fileId}`);
}

/**
 * Sets an active .tex file as the project's main compilation document.
 */
export async function setMainFile(
  projectId: string,
  fileId: string,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/projects/${projectId}/files/${fileId}/set-main`,
    {},
  );
}

/**
 * Restores a soft-deleted file or folder.
 */
export async function restoreFile(projectId: string, fileId: string): Promise<ProjectFileDTO> {
  return apiClient.post<ProjectFileDTO>(`/projects/${projectId}/files/${fileId}/restore`, {});
}

/**
 * Uploads a binary image/figure asset into the project file tree.
 */
export async function uploadProjectAsset(
  projectId: string,
  file: File,
  parentId: string | null = null,
): Promise<{ asset: UploadedAssetDTO; file: ProjectFileDTO }> {
  const init = await apiClient.post<UploadAssetInitResponseData>(
    `/projects/${projectId}/assets/uploads`,
    {
      name: file.name,
      sizeBytes: file.size,
      declaredType: file.type || 'application/octet-stream',
      parentId,
    },
  );

  try {
    return await apiClient.putRaw<{ asset: UploadedAssetDTO; file: ProjectFileDTO }>(
      `/projects/${projectId}/assets/uploads/${init.assetId}/content`,
      file,
      file.type || 'application/octet-stream',
    );
  } catch (err) {
    // Clean up pending asset record if content upload failed
    void apiClient.delete(`/projects/${projectId}/assets/uploads/${init.assetId}`).catch(() => {});
    throw err;
  }
}

/**
 * Fetches an uploaded project asset as a Blob for authenticated preview.
 */
export async function fetchProjectAssetBlob(projectId: string, assetId: string): Promise<Blob> {
  return apiClient.fetchBlob(`/projects/${projectId}/assets/${assetId}/content`);
}

const TEXT_FILE_EXTENSIONS = new Set([
  '.tex',
  '.bib',
  '.sty',
  '.cls',
  '.bst',
  '.txt',
  '.md',
  '.csv',
]);

function isTextUploadFile(file: File): boolean {
  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
  return TEXT_FILE_EXTENSIONS.has(ext) || file.type.startsWith('text/');
}

/**
 * Uploads any supported file (text/LaTeX or binary asset) into the project file tree.
 */
export async function uploadProjectFile(
  projectId: string,
  file: File,
  parentId: string | null = null,
): Promise<ProjectFileDTO> {
  if (isTextUploadFile(file)) {
    const content = await file.text();
    return createFile(projectId, {
      nodeType: 'FILE',
      parentId,
      name: file.name,
      content,
    });
  }

  const uploaded = await uploadProjectAsset(projectId, file, parentId);
  return uploaded.file;
}
