using Cevos.Api.Models;

namespace Cevos.Api.Data;

public sealed class ProjectRevisionConflictException(int expectedRevision, int actualRevision)
    : Exception($"Project revision conflict: expected {expectedRevision}, current revision is {actualRevision}.");

public interface IProjectRepository
{
    Task<IReadOnlyList<Project>> GetAllAsync(CancellationToken cancellationToken = default);
    Task<Project?> GetByIdAsync(int id, CancellationToken cancellationToken = default);
    Task<Project> CreateAsync(Project project, CancellationToken cancellationToken = default);
    Task<Project?> UpdateAsync(int id, Project project, CancellationToken cancellationToken = default);
    Task<bool> DeleteAsync(int id, ProjectActor actor, CancellationToken cancellationToken = default);
    Task<Project> ImportLegacyAsync(Project project, CancellationToken cancellationToken = default);
    Task<bool> AssignOwnerAsync(int id, Guid ownerUserId, ProjectActor actor, string reason, CancellationToken cancellationToken = default);
}