using Cevos.Api.Models;

namespace Cevos.Api.Data;

public sealed class InMemoryProjectRepository : IProjectRepository
{
    private readonly object _sync = new();
    private readonly Dictionary<int, Project> _projects = new();
    private int _nextId;

    public Task<IReadOnlyList<Project>> GetAllAsync(CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        lock (_sync)
        {
            IReadOnlyList<Project> result = _projects.Values
                .OrderByDescending(project => project.UpdatedAt)
                .Select(Clone)
                .ToArray();
            return Task.FromResult(result);
        }
    }

    public Task<Project?> GetByIdAsync(int id, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        lock (_sync)
        {
            return Task.FromResult(_projects.TryGetValue(id, out var project) ? Clone(project) : null);
        }
    }

    public Task<Project> CreateAsync(Project project, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(project);
        cancellationToken.ThrowIfCancellationRequested();

        lock (_sync)
        {
            var now = DateTimeOffset.UtcNow;
            var created = Clone(project);
            created.Id = ++_nextId;
            created.ProjectUid = string.IsNullOrWhiteSpace(created.ProjectUid)
                ? Guid.NewGuid().ToString()
                : created.ProjectUid;
            created.Revision = Math.Max(1, created.Revision);
            created.RevisionId = string.IsNullOrWhiteSpace(created.RevisionId)
                ? Guid.NewGuid().ToString()
                : created.RevisionId;
            created.CreatedAt = now;
            created.UpdatedAt = now;
            created.OwnerUserId = project.Actor?.UserId;
            if (created.VersionHistory.All(version => version.Revision != created.Revision))
            {
                created.VersionHistory.Add(new ProjectVersion
                {
                    Revision = created.Revision,
                    RevisionId = created.RevisionId,
                    SavedAt = now,
                    ChangeSummary = $"Created project revision {created.Revision}.",
                    SnapshotJson = created.ProjectDataJson
                });
            }
            _projects.Add(created.Id, created);
            return Task.FromResult(Clone(created));
        }
    }

    public Task<Project?> UpdateAsync(int id, Project project, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(project);
        cancellationToken.ThrowIfCancellationRequested();

        lock (_sync)
        {
            if (!_projects.TryGetValue(id, out var existing))
            {
                return Task.FromResult<Project?>(null);
            }
            if (project.Actor is { IsAdministrator: false } actor && existing.OwnerUserId != actor.UserId)
                throw new ProjectAccessDeniedException();
            if (project.ExpectedRevision is int expected && expected != existing.Revision)
            {
                throw new ProjectRevisionConflictException(expected, existing.Revision);
            }

            var updated = Clone(project);
            updated.Id = id;
            updated.ProjectUid = existing.ProjectUid;
            updated.Revision = existing.Revision + 1;
            updated.RevisionId = Guid.NewGuid().ToString();
            updated.CreatedAt = existing.CreatedAt;
            updated.OwnerUserId = existing.OwnerUserId;
            updated.UpdatedAt = DateTimeOffset.UtcNow;
            updated.VersionHistory = existing.VersionHistory.Select(version => new ProjectVersion
            {
                Revision = version.Revision,
                RevisionId = version.RevisionId,
                SavedAt = version.SavedAt,
                ChangeSummary = version.ChangeSummary,
                ChangesJson = version.ChangesJson,
                SnapshotJson = version.SnapshotJson
            }).ToList();
            updated.VersionHistory.Add(new ProjectVersion
            {
                Revision = updated.Revision,
                RevisionId = updated.RevisionId,
                SavedAt = updated.UpdatedAt,
                ChangeSummary = $"Saved project revision {updated.Revision}.",
                SnapshotJson = updated.ProjectDataJson
            });
            _projects[id] = updated;
            return Task.FromResult<Project?>(Clone(updated));
        }
    }

    public Task<bool> DeleteAsync(int id, ProjectActor actor, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(actor);
        if (!actor.IsAdministrator) throw new ProjectAccessDeniedException();
        cancellationToken.ThrowIfCancellationRequested();
        lock (_sync)
        {
            return Task.FromResult(_projects.Remove(id));
        }
    }

    public Task<Project> ImportLegacyAsync(Project project, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(project);
        cancellationToken.ThrowIfCancellationRequested();

        lock (_sync)
        {
            var existing = _projects.Values.FirstOrDefault(item =>
                item.ProjectUid == project.ProjectUid && !string.IsNullOrEmpty(project.ProjectUid));
            if (existing is not null)
            {
                if (project.Actor is { IsAdministrator: false } actor && existing.OwnerUserId != actor.UserId)
                    throw new ProjectAccessDeniedException();
                return Task.FromResult(Clone(existing));
            }
        }

        return CreateAsync(project, cancellationToken);
    }

    public Task<bool> AssignOwnerAsync(int id, Guid ownerUserId, ProjectActor actor, string reason, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        if (!actor.IsAdministrator) throw new ProjectAccessDeniedException();
        if (string.IsNullOrWhiteSpace(reason) || reason.Trim().Length > 500)
            throw new ArgumentException("A transfer reason of up to 500 characters is required.", nameof(reason));
        lock (_sync)
        {
            if (!_projects.TryGetValue(id, out var project)) return Task.FromResult(false);
            project.OwnerUserId = ownerUserId;
            return Task.FromResult(true);
        }
    }

    private static Project Clone(Project project) => new()
    {
        Id = project.Id,
        Name = project.Name,
        Status = project.Status,
        VehicleId = project.VehicleId,
        BatteryId = project.BatteryId,
        MotorId = project.MotorId,
        Range = project.Range,
        Cost = project.Cost,
        Battery = project.Battery,
        Motor = project.Motor,
        Power = project.Power,
        Torque = project.Torque,
        ReadinessScore = project.ReadinessScore,
        ProjectUid = project.ProjectUid,
        Revision = project.Revision,
        RevisionId = project.RevisionId,
        ProjectDataJson = project.ProjectDataJson,
        ExpectedRevision = project.ExpectedRevision,
        OwnerUserId = project.OwnerUserId,
        VersionHistory = project.VersionHistory.Select(version => new ProjectVersion
        {
            Revision = version.Revision,
            RevisionId = version.RevisionId,
            SavedAt = version.SavedAt,
            ChangeSummary = version.ChangeSummary,
            ChangesJson = version.ChangesJson,
            SnapshotJson = version.SnapshotJson
        }).ToList(),
        CreatedAt = project.CreatedAt,
        UpdatedAt = project.UpdatedAt
    };
}