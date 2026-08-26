@description('Name of the storage account used for Playwright report artifacts')
param name string

@description('Location for the resource')
param location string

@description('Tags for the resource')
param tags object = {}

@description('Principal that runs the tests and uploads reports')
param testRunnerPrincipalId string = ''

@description('Type of the principal being granted access')
@allowed(['User', 'ServicePrincipal', 'Group'])
param testRunnerPrincipalType string = 'User'

var containerName = 'playwright-reports'

// Trace Viewer fetches trace files straight from blob storage in the browser.
var traceViewerOrigin = 'https://trace.playwright.dev'

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: name
  location: location
  tags: tags
  sku: {
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    accessTier: 'Hot'
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    allowBlobPublicAccess: false
    allowSharedKeyAccess: false
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
  properties: {
    cors: {
      corsRules: [
        {
          allowedOrigins: [traceViewerOrigin]
          allowedMethods: ['GET', 'OPTIONS']
          allowedHeaders: ['*']
          exposedHeaders: ['*']
          maxAgeInSeconds: 3600
        }
      ]
    }
  }
}

resource reportsContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: containerName
  properties: {
    publicAccess: 'None'
  }
}

// Storage Blob Data Contributor
var blobDataContributorRoleId = 'ba92f5b4-2d11-453d-a403-e96b0029c9fe'

resource blobDataContributor 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (!empty(testRunnerPrincipalId)) {
  name: guid(storage.id, testRunnerPrincipalId, blobDataContributorRoleId)
  scope: storage
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', blobDataContributorRoleId)
    principalId: testRunnerPrincipalId
    principalType: testRunnerPrincipalType
  }
}

output name string = storage.name
output id string = storage.id
output blobEndpoint string = storage.properties.primaryEndpoints.blob
output containerName string = reportsContainer.name
output reportContainerUri string = '${storage.properties.primaryEndpoints.blob}${containerName}'
