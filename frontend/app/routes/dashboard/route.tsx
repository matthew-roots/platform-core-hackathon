export default function DashboardPage() {
  const user = { name: "Test User" };

  // Extract first name from the user's name
  const firstName = user.name.split(" ")[0] || "";

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Sidebar */}
      <div className="w-64 bg-white border-r border-gray-200 p-6">
        <div className="space-y-6">
          {/* Organization Section */}
          <div>
            <h3 className="text-sm font-medium text-gray-500 mb-3">
              Organization
            </h3>
            <div className="space-y-2">
              <div className="text-sm text-gray-900">ABC Insurance</div>
            </div>
          </div>

          {/* Workspaces Section */}
          <div>
            <h3 className="text-sm font-medium text-gray-500 mb-3">
              Workspaces
            </h3>
            <div className="space-y-2">
              <div className="text-sm text-gray-900">
                Claims - North America
              </div>
              <div className="text-sm text-gray-900">Claims - Japan</div>
            </div>
          </div>

          {/* Projects Section */}
          <div>
            <h3 className="text-sm font-medium text-gray-500 mb-3">Projects</h3>
            <div className="space-y-2">
              <div className="text-sm text-gray-900">FNOL</div>
              <div className="text-sm text-gray-900">Document Processing</div>
            </div>
          </div>

          {/* Flows Section */}
          <div>
            <h3 className="text-sm font-medium text-gray-500 mb-3">Flows</h3>
            <div className="space-y-2">
              <div className="text-sm text-gray-900">Policy Validation</div>
              <div className="text-sm text-gray-900">FNOL Flow</div>
              <div className="text-sm text-gray-900">Risk Assessment</div>
              <div className="flex items-center">
                <span className="text-sm text-gray-900">Claims Error</span>
                <span className="ml-2 px-2 py-1 text-xs bg-red-100 text-red-800 rounded">
                  Exception
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex">
        {/* Center Content */}
        <div className="flex-1 p-8">
          <div className="max-w-4xl">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              Hello {firstName}! Welcome back to the Roots Platform
            </h1>

            <div className="mb-8">
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h2 className="text-lg font-medium text-gray-900 mb-4">
                  What would you like me to do?
                </h2>
                <p className="text-sm text-gray-500 mb-6">
                  Roots Meta can make mistakes. Please double check your
                  responses.
                </p>

                <div className="flex flex-wrap gap-3">
                  <button className="flex items-center px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                    <span className="mr-2">⭐</span>
                    Create new FNOL flow
                  </button>
                  <button className="flex items-center px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                    <span className="mr-2">🔍</span>
                    Extract policy + claimant details
                  </button>
                  <button className="flex items-center px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
                    <span className="mr-2">🚩</span>
                    Flag potential fraud
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sidebar - Quick Actions */}
        <div className="w-80 bg-white border-l border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">
            Quick Actions
          </h3>

          <div className="space-y-4">
            {/* Create FLOW */}
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="flex items-center mb-2">
                <span className="text-blue-600 mr-2">📊</span>
                <span className="font-medium text-gray-900">Create FLOW</span>
              </div>
              <p className="text-sm text-gray-600">
                Create new process from a template
              </p>
            </div>

            {/* View Knowledge Hub */}
            <div className="bg-green-50 rounded-lg p-4">
              <div className="flex items-center mb-2">
                <span className="text-green-600 mr-2">📚</span>
                <span className="font-medium text-gray-900">
                  View Knowledge Hub
                </span>
              </div>
              <p className="text-sm text-gray-600">
                Review and manage knowledge documents
              </p>
            </div>

            {/* View Active Triggers */}
            <div className="bg-purple-50 rounded-lg p-4">
              <div className="flex items-center mb-2">
                <span className="text-purple-600 mr-2">⚡</span>
                <span className="font-medium text-gray-900">
                  View Active Triggers
                </span>
              </div>
              <p className="text-sm text-gray-600">
                See all your triggers in this project
              </p>
            </div>

            {/* View Documents */}
            <div className="bg-orange-50 rounded-lg p-4">
              <div className="flex items-center mb-2">
                <span className="text-orange-600 mr-2">📄</span>
                <span className="font-medium text-gray-900">
                  View Documents
                </span>
              </div>
              <p className="text-sm text-gray-600">Access files</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
