namespace Cevos.Api.Data;

public sealed record ProjectActor(Guid UserId, bool IsAdministrator);

public sealed class ProjectAccessDeniedException : Exception;
