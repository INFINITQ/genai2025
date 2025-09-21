import React, { useState, useEffect } from "react"; 
import { Link, useNavigate } from "react-router-dom";
import { storage, functions, db } from "../firebaseConfig"; 
import { ref, uploadBytes } from "firebase/storage";
import { httpsCallable } from "firebase/functions";
import { collection, query, where, limit, getDocs, DocumentData } from "firebase/firestore";
import { useAuth } from "../components/context/AuthContext";

interface DocumentAnalysis extends DocumentData {
  id: string;
  fileName: string;
  riskScore: number;
  createdAt: any;
}

interface DashboardData {
  totalDocuments: number;
  lowRiskDocuments: number;
  highRiskDocuments: number;
  recentDocuments: DocumentAnalysis[];
}


const DashboardPage: React.FC = () => {
    const [isLoading, setIsLoading] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState("");
    const [dashboardData, setDashboardData] = useState<DashboardData>({
        totalDocuments: 0,
        lowRiskDocuments: 0,
        highRiskDocuments: 0,
        recentDocuments: []
    });
    const [isLoadingData, setIsLoadingData] = useState(true);
    const navigate = useNavigate();
    const { user, isLoggedIn, loading: authLoading, logout } = useAuth();

    // Redirect to login if not authenticated
    useEffect(() => {
        if (!authLoading && !isLoggedIn) {
            navigate('/login');
        }
    }, [isLoggedIn, authLoading, navigate]);

    // Fetch dashboard data
    useEffect(() => {
        if (!user) return;

        const fetchDashboardData = async () => {
            try {
                setIsLoadingData(true);
                
                // Query user's documents - use simple query while index is building
                const analysesRef = collection(db, "analyses");
                const q = query(
                    analysesRef,
                    where("owner", "==", user.uid),
                    limit(50) // Get more documents to sort in memory
                );
                
                const querySnapshot = await getDocs(q);
                const documents: DocumentAnalysis[] = querySnapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                } as DocumentAnalysis));

                // Sort by createdAt in memory while index is building
                documents.sort((a, b) => {
                    const aTime = a.createdAt?.toDate?.() || new Date(0);
                    const bTime = b.createdAt?.toDate?.() || new Date(0);
                    return bTime.getTime() - aTime.getTime(); // Descending order
                });

                // Calculate statistics
                const totalDocuments = documents.length;
                const lowRiskDocuments = documents.filter(doc => doc.riskScore <= 40).length;
                const highRiskDocuments = documents.filter(doc => doc.riskScore > 75).length;
                const recentDocuments = documents.slice(0, 4).map(doc => ({
                    id: doc.id,
                    fileName: doc.fileName,
                    riskScore: doc.riskScore,
                    createdAt: doc.createdAt
                }));

                setDashboardData({
                    totalDocuments,
                    lowRiskDocuments,
                    highRiskDocuments,
                    recentDocuments
                });
            } catch (error) {
                console.error('Error fetching dashboard data:', error);
            } finally {
                setIsLoadingData(false);
            }
        };

        fetchDashboardData();
    }, [user]);

    const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
  const file = event.target.files?.[0];
  if (!file) return;

  setIsLoading(true);
  setLoadingMessage("Uploading document...");

  try {
    const storageRef = ref(storage, `uploads/${file.name}`);
    await uploadBytes(storageRef, file);
    const filePath = storageRef.fullPath;

    console.log("File uploaded, path:", filePath);
    setLoadingMessage("Analyzing document... (This can take up to a minute)");

    const analyzeDocument = httpsCallable(functions, 'analyzeDocument');
    const result: any = await analyzeDocument({ 
      filePath: filePath, 
      mimeType: file.type, 
      fileName: file.name 
    });

    const { docId } = result.data;
    console.log("Analysis complete! Doc ID:", docId);
    console.log("Result data:", result.data);
    
    // Refresh dashboard data after successful upload
    if (user) {
      console.log("Refreshing dashboard data...");
      const analysesRef = collection(db, "analyses");
      // Use simple query while index is building, then sort in memory
      console.log("Using simple query while index is building...");
      const q = query(
        analysesRef,
        where("owner", "==", user.uid),
        limit(50) // Get more documents to sort in memory
      );
      
      const querySnapshot = await getDocs(q);
      const documents: DocumentAnalysis[] = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as DocumentAnalysis));

      // Sort by createdAt in memory while index is building
      documents.sort((a, b) => {
        const aTime = a.createdAt?.toDate?.() || new Date(0);
        const bTime = b.createdAt?.toDate?.() || new Date(0);
        return bTime.getTime() - aTime.getTime(); // Descending order
      });

      console.log("Fetched and sorted documents:", documents.length);

      const totalDocuments = documents.length;
      const lowRiskDocuments = documents.filter(doc => doc.riskScore <= 40).length;
      const highRiskDocuments = documents.filter(doc => doc.riskScore > 75).length;
      const recentDocuments = documents.slice(0, 4).map(doc => ({
        id: doc.id,
        fileName: doc.fileName,
        riskScore: doc.riskScore,
        createdAt: doc.createdAt
      }));

      setDashboardData({
        totalDocuments,
        lowRiskDocuments,
        highRiskDocuments,
        recentDocuments
      });
      console.log("Dashboard data updated");
    }
    
    console.log("Navigating to chat page with docId:", docId);
    setIsLoading(false);
    
    // Add a small delay to ensure state updates are complete
    setTimeout(() => {
      console.log("Attempting navigation to:", `/chat/${docId}`);
      navigate(`/chat/${docId}`);
    }, 100);

  } catch (error) {
    console.error("Upload & Analysis Failed:", error);
    console.error("Error details:", error);
    if (error instanceof Error) {
    setLoadingMessage(`Error: ${error.message}`);
} else {
    setLoadingMessage("An unknown error occurred. Please try again.");
}
    setIsLoading(false);
    
    // Show error to user
   if (error instanceof Error) {
    alert(`Upload failed: ${error.message}`);
} else {
    alert("Upload failed. Please check your connection and try again.");
}
  }
};
  // Show loading state while checking authentication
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
                className="sidebar-item flex items-center p-3 text-blue-600 bg-blue-50 rounded-lg w-full text-left transition-colors"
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
                className="sidebar-item flex items-center p-3 text-gray-600 hover:bg-gray-50 rounded-lg w-full text-left transition-colors"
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

        <div className="p-4 border-t">
          <h3 className="text-xs font-semibold text-gray-400 mb-2">
            RECENT DOCUMENTS
          </h3>
          <ul className="space-y-2 text-sm">
            {isLoadingData ? (
              <li className="text-gray-500">Loading documents...</li>
            ) : dashboardData.recentDocuments.length > 0 ? (
              dashboardData.recentDocuments.map((doc: DocumentAnalysis) => (
                <li 
                  key={doc.id}
                  className="flex items-center text-gray-600 hover:text-gray-800 cursor-pointer"
                  onClick={() => navigate(`/chat/${doc.id}`)}
                >
                  <i className={`fas fa-file-alt mr-2 ${
                    doc.riskScore > 75 ? 'text-red-500' :
                    doc.riskScore > 40 ? 'text-yellow-500' : 'text-green-500'
                  }`}></i>
                  <span className="truncate">{doc.fileName}</span>
                </li>
              ))
            ) : (
              <li className="text-gray-500">No documents yet</li>
            )}
          </ul>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-2xl font-bold mb-2">Dashboard</h1>
            <p className="text-gray-600">
              Welcome back! Here's your document analysis overview.
            </p>
          </div>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center"
          >
            <i className="fas fa-sync-alt mr-2"></i>
            Refresh
          </button>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
          <div className="bg-white p-6 rounded-lg shadow-md flex items-center">
            <i className="fas fa-file-alt text-blue-500 text-3xl mr-4"></i>
            <div>
              <p className="text-gray-500">Documents Analyzed</p>
              <p className="text-2xl font-bold">
                {isLoadingData ? '...' : dashboardData.totalDocuments}
              </p>
              <p className="text-xs text-gray-400 mt-1">Total processed</p>
            </div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow-md flex items-center">
            <i className="fas fa-check-circle text-green-500 text-3xl mr-4"></i>
            <div>
              <p className="text-gray-500">Low Risk</p>
              <p className="text-2xl font-bold">
                {isLoadingData ? '...' : dashboardData.lowRiskDocuments}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {isLoadingData ? '...' : dashboardData.totalDocuments > 0 ? 
                  Math.round((dashboardData.lowRiskDocuments / dashboardData.totalDocuments) * 100) : 0}% of total
              </p>
            </div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow-md flex items-center">
            <i className="fas fa-exclamation-triangle text-yellow-500 text-3xl mr-4"></i>
            <div>
              <p className="text-gray-500">Medium Risk</p>
              <p className="text-2xl font-bold">
                {isLoadingData ? '...' : dashboardData.totalDocuments - dashboardData.lowRiskDocuments - dashboardData.highRiskDocuments}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {isLoadingData ? '...' : dashboardData.totalDocuments > 0 ? 
                  Math.round(((dashboardData.totalDocuments - dashboardData.lowRiskDocuments - dashboardData.highRiskDocuments) / dashboardData.totalDocuments) * 100) : 0}% of total
              </p>
            </div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow-md flex items-center">
            <i className="fas fa-exclamation-triangle text-red-500 text-3xl mr-4"></i>
            <div>
              <p className="text-gray-500">High Risk</p>
              <p className="text-2xl font-bold">
                {isLoadingData ? '...' : dashboardData.highRiskDocuments}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {isLoadingData ? '...' : dashboardData.totalDocuments > 0 ? 
                  Math.round((dashboardData.highRiskDocuments / dashboardData.totalDocuments) * 100) : 0}% of total
              </p>
            </div>
          </div>
        </div>

        {/* Upload Section */}
        <div className="bg-white p-6 rounded-lg shadow-md">
          <h2 className="text-lg font-semibold mb-4">Upload New Document</h2>

          {isLoading ? (
            <div className="text-center p-6">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="text-gray-600 mt-4">{loadingMessage}</p>
            </div>
          ) : (
            <label className="border-2 border-dashed border-gray-300 p-6 rounded-lg text-center cursor-pointer hover:border-blue-400 transition block">
              <i className="fas fa-cloud-upload-alt text-gray-400 text-4xl mb-2"></i>
              <p className="text-gray-500">
                Drag & drop or click to browse
              </p>
              <p className="text-sm text-gray-400">
                Supports PDF, PNG, JPG
              </p>
              
              <input 
                type="file" 
                className="hidden" 
                onChange={handleFileUpload} 
                accept=".pdf,.png,.jpg,.jpeg"
              />
            </label>
          )}

          <div className="flex justify-center gap-8 mt-6">
            <div className="bg-gray-50 p-4 rounded-lg text-center opacity-50">
              <i className="fas fa-file-pdf text-red-500 text-2xl mb-2"></i>
              <p className="text-sm text-gray-600">PDF Document</p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg text-center opacity-50">
              <i className="fas fa-image text-green-500 text-2xl mb-2"></i>
              <p className="text-sm text-gray-600">Scanned Image</p>
            </div>
          </div>
        </div>

        {/* Recent Documents */}
        <div className="bg-white p-6 rounded-lg shadow-md">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Recent Documents</h2>
            <Link
              to="/documents"
              className="text-blue-600 hover:text-blue-800 text-sm font-medium flex items-center"
            >
              View All <i className="fas fa-arrow-right ml-1"></i>
            </Link>
          </div>
          {dashboardData.recentDocuments.length === 0 ? (
            <div className="text-center py-8">
              <i className="fas fa-file-alt text-gray-300 text-4xl mb-4"></i>
              <p className="text-gray-500 mb-2">No documents analyzed yet</p>
              <p className="text-sm text-gray-400">Upload your first document to get started</p>
            </div>
          ) : (
            <div className="space-y-3">
              {dashboardData.recentDocuments.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
                  <div className="flex items-center flex-1">
                    <div className="flex-shrink-0 mr-4">
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${
                        doc.riskScore > 75 ? 'bg-red-100' :
                        doc.riskScore > 40 ? 'bg-yellow-100' : 'bg-green-100'
                      }`}>
                        <i className={`fas fa-file-alt text-lg ${
                          doc.riskScore > 75 ? 'text-red-600' :
                          doc.riskScore > 40 ? 'text-yellow-600' : 'text-green-600'
                        }`}></i>
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 truncate">{doc.fileName}</p>
                      <p className="text-sm text-gray-500">
                        {doc.createdAt?.toDate?.()?.toLocaleDateString() || 'Unknown date'}
                      </p>
                      <div className="flex items-center mt-1">
                        <div className="w-16 bg-gray-200 rounded-full h-1 mr-2">
                          <div 
                            className={`h-1 rounded-full ${
                              doc.riskScore > 75 ? 'bg-red-500' :
                              doc.riskScore > 40 ? 'bg-yellow-500' : 'bg-green-500'
                            }`}
                            style={{ width: `${doc.riskScore}%` }}
                          ></div>
                        </div>
                        <span className="text-xs text-gray-500">{doc.riskScore}/100</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                      doc.riskScore > 75 ? 'bg-red-100 text-red-700' :
                      doc.riskScore > 40 ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'
                    }`}>
                      {doc.riskScore > 75 ? 'High Risk' :
                       doc.riskScore > 40 ? 'Medium Risk' : 'Low Risk'}
                    </span>
                    <Link
                      to={`/chat/${doc.id}`}
                      className="bg-blue-600 text-white px-3 py-1 rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium flex items-center"
                    >
                      <i className="fas fa-comments mr-1"></i>
                      Chat
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default DashboardPage;

