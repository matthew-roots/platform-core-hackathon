// Kubernetes Secrets integration interfaces

export interface K8sSecretManifest {
  apiVersion: "v1";
  kind: "Secret";
  metadata: {
    name: string;
    namespace: string;
    labels: Record<string, string>;
  };
  type: "Opaque" | "kubernetes.io/tls" | "kubernetes.io/dockerconfigjson";
  data?: Record<string, string>; // Base64 encoded values
  stringData?: Record<string, string>; // Plain text values (K8s will base64 encode)
}

export interface K8sSecretsConfig {
  namespace: string; // "workflow-runners"
  secretTTL: string; // "1h" - Auto cleanup time
  mockMode: boolean; // Use local secrets instead of K8s
}

export interface WorkflowSecretInjection {
  workItemId: string;
  secretName: string;
  secretMountPath?: string; // Path where secrets are mounted in containers
  environmentId: string;
  variables: Record<string, string>;
}

// Local development K8s secrets mocking
export interface LocalK8sSecretsConfig {
  enabled: boolean;
  secretsPath: string; // Path to local secrets JSON files
  mockSecrets: Record<string, Record<string, string>>; // workItemId -> variables
}
