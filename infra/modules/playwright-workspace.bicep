@description('Name of the Playwright workspace (3-24 alphanumeric characters or hyphens)')
@minLength(3)
@maxLength(24)
param name string

@description('Location for the resource')
param location string

@description('Tags for the resource')
param tags object = {}

@description('Keep browser sessions in the workspace region for lower latency')
@allowed(['Enabled', 'Disabled'])
param regionalAffinity string = 'Enabled'

// Access tokens behave like long-lived passwords; Entra ID is the supported
// auth path and the only one that works with portal reporting.
@allowed(['Enabled', 'Disabled'])
param localAuth string = 'Disabled'

resource workspace 'Microsoft.LoadTestService/playwrightWorkspaces@2025-09-01' = {
  name: name
  location: location
  tags: tags
  properties: {
    regionalAffinity: regionalAffinity
    localAuth: localAuth
  }
}

output name string = workspace.name
output id string = workspace.id
output workspaceId string = workspace.properties.workspaceId
output dataplaneUri string = workspace.properties.dataplaneUri
output serviceUrl string = 'wss://${workspace.properties.dataplaneUri}/browsers'
