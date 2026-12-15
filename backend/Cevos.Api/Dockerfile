FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY backend/Cevos.Api/Cevos.Api.csproj backend/Cevos.Api/Cevos.Api.csproj
RUN dotnet restore backend/Cevos.Api/Cevos.Api.csproj

COPY backend/Cevos.Api backend/Cevos.Api
COPY data/vehicles.json data/vehicles.json
RUN dotnet publish backend/Cevos.Api/Cevos.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish ./
ENV ASPNETCORE_URLS=http://+:5000
EXPOSE 5000
ENTRYPOINT ["dotnet", "Cevos.Api.dll"]
