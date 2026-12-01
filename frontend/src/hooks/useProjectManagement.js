import { useEffect, useRef, useState } from "react";
import { saveProjectRevision } from "../services/projectConfiguration";
import {
  deleteProject as deleteProjectApi,
  getProject,
  getProjects,
  importLegacyProjects,
  saveProject as saveProjectApi,
} from "../services/api";

const usePostgreSqlPersistence = import.meta.env.VITE_PROJECT_PERSISTENCE === "postgres";

const getStoredProjects = () => {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(window.localStorage.getItem("cevos-projects") || "[]");
  } catch (error) {
    console.warn("Failed to read saved projects", error);
    return [];
  }
};

export default function useProjectManagement(session = null) {
  const [projects, setProjects] = useState(() => usePostgreSqlPersistence ? [] : getStoredProjects());
  const [selectedSavedProjectId, setSelectedSavedProjectId] = useState("");
  const [persistenceError, setPersistenceError] = useState("");
  const [apiLoaded, setApiLoaded] = useState(!usePostgreSqlPersistence);
  const [loadedSession, setLoadedSession] = useState(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const initialLocalProjects = useRef(usePostgreSqlPersistence ? getStoredProjects() : []);

  useEffect(() => {
    if (!usePostgreSqlPersistence) return undefined;
    if (!session) {
      setProjects([]);
      setPersistenceError("");
      setApiLoaded(false);
      setLoadedSession(null);
      return undefined;
    }
    let active = true;
    const loadFromApi = async () => {
      try {
        const summaries = await getProjects();
        const savedProjects = await Promise.all(summaries.map((project) => getProject(project.apiId)));
        if (active) {
          setProjects(savedProjects);
          setPersistenceError("");
          setApiLoaded(true);
          setLoadedSession(session);
        }
      } catch (error) {
        if (active) {
          setPersistenceError(
            `Project storage could not be loaded: ${error instanceof Error ? error.message : String(error)}`,
          );
          setApiLoaded(false);
          setLoadedSession(null);
        }
      }
    };
    void loadFromApi();
    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    if (!apiLoaded) return;
    if (!usePostgreSqlPersistence && typeof window !== "undefined") window.localStorage.setItem("cevos-projects", JSON.stringify(projects));
    if (!projects.length) setSelectedSavedProjectId("");
    else if (!projects.some((project) => String(project.id) === selectedSavedProjectId)) {
      setSelectedSavedProjectId(String(projects[projects.length - 1].id));
    }
  }, [apiLoaded, projects, selectedSavedProjectId]);

  const saveProject = (project) => {
    if (usePostgreSqlPersistence && (!apiLoaded || loadedSession !== session)) {
      throw new Error("Project storage is still loading. Try saving again shortly.");
    }
    const existing = projects.find((item) => String(item.id) === String(project.id)
      || (project.projectUid && item.projectUid === project.projectUid));
    const nextProject = saveProjectRevision(existing || null, project);
    if (usePostgreSqlPersistence) {
      return (async () => {
        try {
          const persistedProject = await saveProjectApi({
            ...nextProject,
            apiId: existing?.apiId,
            expectedRevision: existing?.revision,
          });
          if (sessionRef.current !== session) throw new Error("Session changed while saving.");
          setProjects((current) => existing
            ? current.map((item) => item.projectUid === existing.projectUid ? persistedProject : item)
            : [...current, persistedProject]);
          setPersistenceError("");
          return persistedProject;
        } catch (error) {
          if (sessionRef.current === session) setPersistenceError(
            `Project could not be saved: ${error instanceof Error ? error.message : String(error)}`,
          );
          throw error;
        }
      })();
    }
    setProjects((current) => existing
      ? current.map((item) => String(item.id) === String(existing.id) ? nextProject : item)
      : [...current, nextProject]);
    return nextProject;
  };
  const deleteProject = (projectId) => {
    if (!usePostgreSqlPersistence) {
      setProjects((current) => current.filter((project) => project.id !== projectId));
      return;
    }
    const project = projects.find((item) => String(item.id) === String(projectId));
    if (!project?.apiId) {
      setProjects((current) => current.filter((item) => String(item.id) !== String(projectId)));
      return;
    }
    return deleteProjectApi(project.apiId).then(() => {
      if (sessionRef.current !== session) return;
      setProjects((current) => current.filter((item) => item.apiId !== project.apiId));
      setPersistenceError("");
    }).catch((error) => {
      if (sessionRef.current !== session) return;
      setPersistenceError(
        `Project could not be deleted: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  };
  const clearProjects = async () => {
    if (usePostgreSqlPersistence) {
      try {
        for (const project of projects) {
          if (sessionRef.current !== session) return;
          if (project.apiId) await deleteProjectApi(project.apiId);
        }
        if (sessionRef.current !== session) return;
        setProjects([]);
        setPersistenceError("");
      } catch (error) {
        if (sessionRef.current !== session) return;
        setPersistenceError(
          `Projects could not be cleared: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      return;
    }
    if (typeof window !== "undefined") window.localStorage.removeItem("cevos-projects");
    setProjects([]);
  };
  const importLocalProjects = async () => {
    try {
      const local = initialLocalProjects.current.filter((project) => !project.apiId);
      const imported = await importLegacyProjects(local, () => sessionRef.current === session);
      if (sessionRef.current !== session) return;
      setProjects((current) => [
        ...current.filter((project) => !imported.some((item) => item.projectUid === project.projectUid)),
        ...imported,
      ]);
      setPersistenceError("");
    } catch (error) {
      if (sessionRef.current !== session) return;
      setPersistenceError(`Local import failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const selectedSavedProject = projects.find((project) => String(project.id) === selectedSavedProjectId) || projects[projects.length - 1] || null;

  return {
    projects,
    selectedSavedProjectId,
    setSelectedSavedProjectId,
    selectedSavedProject,
    saveProject,
    deleteProject,
    clearProjects,
    persistenceError,
    persistenceMode: usePostgreSqlPersistence ? "postgres" : "local",
    apiReady: apiLoaded && loadedSession === session,
    importLocalProjects,
    localImportCount: initialLocalProjects.current.filter((project) => !project.apiId).length,
  };
}
