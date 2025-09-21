import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../firebaseConfig';
import { collection, query, where, orderBy, getDocs, DocumentData } from 'firebase/firestore';
import { useAuth } from '../components/context/AuthContext';

interface DocumentAnalysis extends DocumentData {
  id: string;
  fileName: string;
  riskScore: number;
  createdAt: any;
  riskClauses: any[];
}

const AnalyticsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isLoggedIn, loading: authLoading, logout } = useAuth();
  const [documents, setDocuments] = useState<DocumentAnalysis[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isLoggedIn) {
      navigate('/login');
    }
  }, [isLoggedIn, authLoading, navigate]);

  // Fetch documents for analytics
  useEffect(() => {
    if (!user) return;

    const fetchDocuments = async () => {
      try {
        setIsLoading(true);
        const analysesRef = collection(db, "analyses");
        const q = query(
          analysesRef,
          where("owner", "==", user.uid),
          orderBy("createdAt", "desc")
        );
        
        const querySnapshot = await getDocs(q);
        const docs: DocumentAnalysis[] = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as DocumentAnalysis));

        setDocuments(docs);
      } catch (error) {
        console.error('Error fetching documents:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDocuments();
  }, [user]);

  const getRiskLevel = (score: number) => {
    if (score <= 40) return 'low';
    if (score <= 75) return 'medium';
    return 'high';
  };

  const getAnalytics = () => {
    const totalDocuments = documents.length;
    const lowRisk = documents.filter(doc => getRiskLevel(doc.riskScore) === 'low').length;
    const mediumRisk = documents.filter(doc => getRiskLevel(doc.riskScore) === 'medium').length;
    const highRisk = documents.filter(doc => getRiskLevel(doc.riskScore) === 'high').length;
    
    const averageRiskScore = totalDocuments > 0 
      ? documents.reduce((sum, doc) => sum + doc.riskScore, 0) / totalDocuments 
      : 0;
    
    const totalRiskClauses = documents.reduce((sum, doc) => sum + (doc.riskClauses?.length || 0), 0);
    
    const monthlyData = documents.reduce((acc, doc) => {
      const date = doc.createdAt?.toDate?.();
      if (date) {
        const month = date.toISOString().substring(0, 7); // YYYY-MM
        acc[month] = (acc[month] || 0) + 1;
      }
      return acc;
    }, {} as Record<string, number>);

    return {
      totalDocuments,
      lowRisk,
      mediumRisk,
      highRisk,
      averageRiskScore: Math.round(averageRiskScore),
      totalRiskClauses,
      monthlyData
    };
  };

  const analytics = getAnalytics();

  if (authLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <p className="ml-4 text-gray-600">Loading...</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-white shadow-md flex flex-col">
        <div className="p-4 border-b">
          <Link
            to="/"
            className="text-xl font-bold text-blue-600 flex items-center hover:text-blue-700"
          >
            <i className="fas fa-scale-balanced mr-2"></i>
            <span>LegiSafe</span>
          </Link>
        </div>

        <nav className="p-4 flex-1">
          <ul className="space-y-2">
            <li>
              <Link
                to="/"
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-home mr-3"></i>
                <span>Home</span>
              </Link>
            </li>

            <li>
              <Link
                to="/dashboard"
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-tachometer-alt mr-3"></i>
                <span>Dashboard</span>
              </Link>
            </li>

            <li>
              <Link
                to="/documents"
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-file-alt mr-3"></i>
                <span>Documents</span>
              </Link>
            </li>

            <li>
              <Link
                to="/chats"
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-comments mr-3"></i>
                <span>Chats</span>
              </Link>
            </li>

            <li>
              <Link
                to="/analytics"
                className="sidebar-item flex items-center p-3 text-blue-600 bg-blue-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-chart-line mr-3"></i>
                <span>Analytics</span>
              </Link>
            </li>

            <li>
              <Link
                to="/settings"
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
              >
                <i className="fas fa-cog mr-3"></i>
                <span>Settings</span>
              </Link>
            </li>
          </ul>
        </nav>

        {/* Logout Button */}
        <div className="p-4 border-t">
          <button
            onClick={logout}
            className="w-full flex items-center p-3 text-gray-600 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors"
          >
            <i className="fas fa-sign-out-alt mr-3"></i>
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold mb-2">Analytics</h1>
          <p className="text-gray-600">
            Insights and trends from your document analysis.
          </p>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            <p className="ml-4 text-gray-600">Loading analytics...</p>
          </div>
        ) : analytics.totalDocuments === 0 ? (
          <div className="text-center py-12">
            <i className="fas fa-chart-line text-gray-400 text-6xl mb-4"></i>
            <h3 className="text-xl font-semibold text-gray-600 mb-2">No analytics available</h3>
            <p className="text-gray-500 mb-4">
              Upload some documents to see analytics and insights.
            </p>
            <Link
              to="/dashboard"
              className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <i className="fas fa-plus mr-2"></i>
              Upload Your First Document
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Overview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-white p-6 rounded-lg shadow-md">
                <div className="flex items-center">
                  <i className="fas fa-file-alt text-blue-500 text-3xl mr-4"></i>
                  <div>
                    <p className="text-gray-500 text-sm">Total Documents</p>
                    <p className="text-2xl font-bold">{analytics.totalDocuments}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow-md">
                <div className="flex items-center">
                  <i className="fas fa-chart-pie text-green-500 text-3xl mr-4"></i>
                  <div>
                    <p className="text-gray-500 text-sm">Average Risk Score</p>
                    <p className="text-2xl font-bold">{analytics.averageRiskScore}/100</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow-md">
                <div className="flex items-center">
                  <i className="fas fa-exclamation-triangle text-red-500 text-3xl mr-4"></i>
                  <div>
                    <p className="text-gray-500 text-sm">Total Risk Clauses</p>
                    <p className="text-2xl font-bold">{analytics.totalRiskClauses}</p>
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow-md">
                <div className="flex items-center">
                  <i className="fas fa-percentage text-purple-500 text-3xl mr-4"></i>
                  <div>
                    <p className="text-gray-500 text-sm">High Risk Rate</p>
                    <p className="text-2xl font-bold">
                      {analytics.totalDocuments > 0 
                        ? Math.round((analytics.highRisk / analytics.totalDocuments) * 100)
                        : 0}%
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Risk Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-lg shadow-md">
                <h3 className="text-lg font-semibold mb-4">Risk Distribution</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className="w-4 h-4 bg-green-500 rounded mr-3"></div>
                      <span className="text-gray-700">Low Risk</span>
                    </div>
                    <div className="flex items-center">
                      <span className="text-2xl font-bold text-green-600 mr-2">{analytics.lowRisk}</span>
                      <span className="text-gray-500">
                        ({analytics.totalDocuments > 0 ? Math.round((analytics.lowRisk / analytics.totalDocuments) * 100) : 0}%)
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className="w-4 h-4 bg-yellow-500 rounded mr-3"></div>
                      <span className="text-gray-700">Medium Risk</span>
                    </div>
                    <div className="flex items-center">
                      <span className="text-2xl font-bold text-yellow-600 mr-2">{analytics.mediumRisk}</span>
                      <span className="text-gray-500">
                        ({analytics.totalDocuments > 0 ? Math.round((analytics.mediumRisk / analytics.totalDocuments) * 100) : 0}%)
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <div className="w-4 h-4 bg-red-500 rounded mr-3"></div>
                      <span className="text-gray-700">High Risk</span>
                    </div>
                    <div className="flex items-center">
                      <span className="text-2xl font-bold text-red-600 mr-2">{analytics.highRisk}</span>
                      <span className="text-gray-500">
                        ({analytics.totalDocuments > 0 ? Math.round((analytics.highRisk / analytics.totalDocuments) * 100) : 0}%)
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white p-6 rounded-lg shadow-md">
                <h3 className="text-lg font-semibold mb-4">Recent Activity</h3>
                <div className="space-y-3">
                  {documents.slice(0, 5).map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-800 truncate">{doc.fileName}</p>
                        <p className="text-xs text-gray-500">
                          {doc.createdAt?.toDate?.()?.toLocaleDateString() || 'Unknown date'}
                        </p>
                      </div>
                      <div className="ml-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          getRiskLevel(doc.riskScore) === 'low' ? 'bg-green-100 text-green-600' :
                          getRiskLevel(doc.riskScore) === 'medium' ? 'bg-yellow-100 text-yellow-600' :
                          'bg-red-100 text-red-600'
                        }`}>
                          {doc.riskScore}/100
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Monthly Upload Chart */}
            {Object.keys(analytics.monthlyData).length > 0 && (
              <div className="bg-white p-6 rounded-lg shadow-md">
                <h3 className="text-lg font-semibold mb-4">Uploads Over Time</h3>
                <div className="space-y-2">
                  {Object.entries(analytics.monthlyData)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([month, count]) => (
                    <div key={month} className="flex items-center justify-between">
                      <span className="text-gray-700">{month}</span>
                      <div className="flex items-center">
                        <div className="w-32 bg-gray-200 rounded-full h-2 mr-3">
                          <div 
                            className="bg-blue-600 h-2 rounded-full" 
                            style={{ width: `${(count / Math.max(...Object.values(analytics.monthlyData))) * 100}%` }}
                          ></div>
                        </div>
                        <span className="text-sm font-medium text-gray-600">{count}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

export default AnalyticsPage;
