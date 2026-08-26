targetScope = 'subscription'

@minLength(1)
@maxLength(64)
@description('Name of the environment (used for resource naming)')
param environmentName string

@minLength(1)
@description('Primary location for all resources')
param location string

@description('Principal that runs the tests; granted access to the report storage account')
param testRunnerPrincipalId string = ''

@description('Type of the principal running the tests')
@allowed(['User', 'ServicePrincipal', 'Group'])
param testRunnerPrincipalType string = 'User'

var abbrs = loadJsonContent('./abbreviations.json')
var resourceToken = toLower(uniqueString(subscription().id, environmentName, location))
var tags = {
  'azd-env-name': environmentName
}

// Resource Group
resource rg 'Microsoft.Resources/resourceGroups@2022-09-01' = {
  name: '${abbrs.resourcesResourceGroups}${environmentName}'
  location: location
  tags: tags
}

// Log Analytics Workspace
module logAnalytics 'modules/log-analytics.bicep' = {
  name: 'log-analytics'
  scope: rg
  params: {
    name: '${abbrs.operationalInsightsWorkspaces}${resourceToken}'
    location: location
    tags: tags
  }
}

// Azure Static Web App
module staticWebApp 'modules/static-web-app.bicep' = {
  name: 'static-web-app'
  scope: rg
  params: {
    name: '${abbrs.webStaticSites}${resourceToken}'
    location: location
    tags: tags
  }
}

// Playwright Workspace — cloud-hosted browsers for the test suite
module playwrightWorkspace 'modules/playwright-workspace.bicep' = {
  name: 'playwright-workspace'
  scope: rg
  params: {
    name: 'pww-${resourceToken}'
    location: location
    tags: tags
  }
}

// Storage for Playwright HTML reports and traces surfaced in the portal
module reportStorage 'modules/storage.bicep' = {
  name: 'report-storage'
  scope: rg
  params: {
    name: '${abbrs.storageStorageAccounts}${resourceToken}'
    location: location
    tags: tags
    testRunnerPrincipalId: testRunnerPrincipalId
    testRunnerPrincipalType: testRunnerPrincipalType
  }
}

// Outputs for azd
output AZURE_LOCATION string = location
output AZURE_TENANT_ID string = tenant().tenantId
output AZURE_RESOURCE_GROUP string = rg.name
output WEB_URI string = staticWebApp.outputs.uri
output APP_URL string = staticWebApp.outputs.uri
output PLAYWRIGHT_SERVICE_URL string = playwrightWorkspace.outputs.serviceUrl
output PLAYWRIGHT_WORKSPACE_NAME string = playwrightWorkspace.outputs.name
output PLAYWRIGHT_REPORT_STORAGE_ACCOUNT string = reportStorage.outputs.name
output PLAYWRIGHT_REPORT_CONTAINER_URI string = reportStorage.outputs.reportContainerUri
