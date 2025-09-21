import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db } from '../firebaseConfig';
import { collection, query, where, limit, getDocs, DocumentData } from 'firebase/firestore';
import { useAuth } from '../components/context/AuthContext';

interface DocumentAnalysis extends DocumentData {
  id: string;
  fileName: string;
  riskScore: number;
  createdAt: any;
  summary: string;
  riskClauses: any[];
}

const DocumentsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, isLoggedIn, loading: authLoading, logout } = useAuth();
  const [documents, setDocuments] = useState<DocumentAnalysis[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'low' | 'medium' | 'high'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !isLoggedIn) {
      navigate('/login');
    }
  }, [isLoggedIn, authLoading, navigate]);

  // Fetch documents
  useEffect(() => {
    if (!user) return;

    const fetchDocuments = async () => {
      try {
        setIsLoading(true);
        const analysesRef = collection(db, "analyses");
        const q = query(
          analysesRef,
          where("owner", "==", user.uid),
          limit(100) // Get more documents to sort in memory
        );
        
        const querySnapshot = await getDocs(q);
        const docs: DocumentAnalysis[] = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as DocumentAnalysis));

        // Sort by createdAt in memory while index is building
        docs.sort((a, b) => {
          const aTime = a.createdAt?.toDate?.() || new Date(0);
          const bTime = b.createdAt?.toDate?.() || new Date(0);
          return bTime.getTime() - aTime.getTime(); // Descending order
        });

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

  const getRiskColor = (score: number) => {
    if (score <= 40) return 'text-green-600 bg-green-100';
    if (score <= 75) return 'text-yellow-600 bg-yellow-100';
    return 'text-red-600 bg-red-100';
  };

  const filteredDocuments = documents.filter(doc => {
    // Filter by risk level
    const riskLevelMatch = filter === 'all' || getRiskLevel(doc.riskScore) === filter;
    
    // Filter by search term
    const searchMatch = searchTerm === '' || 
      doc.fileName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.summary.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (doc.riskClauses && doc.riskClauses.some((clause: any) => 
        clause.clauseTitle.toLowerCase().includes(searchTerm.toLowerCase())
      ));
    
    return riskLevelMatch && searchMatch;
  });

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
                className="sidebar-item flex items-center p-3 text-blue-600 bg-blue-50 rounded-lg w-full text-left transition-colors"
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
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-2xl font-bold mb-2">My Documents</h1>
            <p className="text-gray-600">
              View and manage all your analyzed documents.
            </p>
          </div>
          <Link
            to="/dashboard"
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center"
          >
            <i className="fas fa-plus mr-2"></i>
            Upload New Document
          </Link>
        </div>

        {/* Search Bar */}
        <div className="mb-6">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <i className="fas fa-search text-gray-400"></i>
            </div>
            <input
              type="text"
              placeholder="Search documents by name, summary, or risk clauses..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center"
              >
                <i className="fas fa-times text-gray-400 hover:text-gray-600"></i>
              </button>
            )}
          </div>
        </div>

        {/* Filter Buttons */}
        <div className="mb-6 flex flex-wrap gap-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-lg transition-colors ${
              filter === 'all' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            All Documents ({documents.filter(doc => 
              searchTerm === '' || 
              doc.fileName.toLowerCase().includes(searchTerm.toLowerCase()) ||
              doc.summary.toLowerCase().includes(searchTerm.toLowerCase()) ||
              (doc.riskClauses && doc.riskClauses.some((clause: any) => 
                clause.clauseTitle.toLowerCase().includes(searchTerm.toLowerCase())
              ))
            ).length})
          </button>
          <button
            onClick={() => setFilter('low')}
            className={`px-4 py-2 rounded-lg transition-colors ${
              filter === 'low' ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            Low Risk ({documents.filter(d => 
              getRiskLevel(d.riskScore) === 'low' && (
                searchTerm === '' || 
                d.fileName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                d.summary.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (d.riskClauses && d.riskClauses.some((clause: any) => 
                  clause.clauseTitle.toLowerCase().includes(searchTerm.toLowerCase())
                ))
              )
            ).length})
          </button>
          <button
            onClick={() => setFilter('medium')}
            className={`px-4 py-2 rounded-lg transition-colors ${
              filter === 'medium' ? 'bg-yellow-600 text-white' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            Medium Risk ({documents.filter(d => 
              getRiskLevel(d.riskScore) === 'medium' && (
                searchTerm === '' || 
                d.fileName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                d.summary.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (d.riskClauses && d.riskClauses.some((clause: any) => 
                  clause.clauseTitle.toLowerCase().includes(searchTerm.toLowerCase())
                ))
              )
            ).length})
          </button>
          <button
            onClick={() => setFilter('high')}
            className={`px-4 py-2 rounded-lg transition-colors ${
              filter === 'high' ? 'bg-red-600 text-white' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            High Risk ({documents.filter(d => 
              getRiskLevel(d.riskScore) === 'high' && (
                searchTerm === '' || 
                d.fileName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                d.summary.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (d.riskClauses && d.riskClauses.some((clause: any) => 
                  clause.clauseTitle.toLowerCase().includes(searchTerm.toLowerCase())
                ))
              )
            ).length})
          </button>
        </div>

        {/* Documents List */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            <p className="ml-4 text-gray-600">Loading documents...</p>
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="text-center py-12">
            <i className="fas fa-file-alt text-gray-400 text-6xl mb-4"></i>
            <h3 className="text-xl font-semibold text-gray-600 mb-2">No documents found</h3>
            <p className="text-gray-500 mb-4">
              {filter === 'all' 
                ? "You haven't uploaded any documents yet."
                : `No ${filter} risk documents found.`
              }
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
          <div className="grid gap-6">
            {filteredDocuments.map((doc) => (
              <div key={doc.id} className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex-1">
                    <div className="flex items-center mb-2">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center mr-3 ${
                        doc.riskScore > 75 ? 'bg-red-100' :
                        doc.riskScore > 40 ? 'bg-yellow-100' : 'bg-green-100'
                      }`}>
                        <i className={`fas fa-file-alt ${
                          doc.riskScore > 75 ? 'text-red-600' :
                          doc.riskScore > 40 ? 'text-yellow-600' : 'text-green-600'
                        }`}></i>
                      </div>
                      <div className="flex-1">
                        <h3 className="text-lg font-semibold text-gray-800">{doc.fileName}</h3>
                        <p className="text-gray-600 text-sm">
                          Uploaded: {doc.createdAt?.toDate?.()?.toLocaleDateString() || 'Unknown date'}
                        </p>
                      </div>
                    </div>
                    <div className="mb-3">
                      <p className="text-gray-700 text-sm leading-relaxed">{doc.summary}</p>
                    </div>
                    
                    {/* Risk Clauses Preview */}
                    {doc.riskClauses && doc.riskClauses.length > 0 && (
                      <div className="mb-3">
                        <p className="text-sm font-medium text-gray-600 mb-2">Key Risk Areas:</p>
                        <div className="flex flex-wrap gap-1">
                          {doc.riskClauses.slice(0, 3).map((clause: any, index: number) => (
                            <span key={index} className={`px-2 py-1 rounded-full text-xs ${
                              clause.riskLevel.toLowerCase() === 'high' ? 'bg-red-100 text-red-700' :
                              clause.riskLevel.toLowerCase() === 'medium' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'
                            }`}>
                              {clause.clauseTitle}
                            </span>
                          ))}
                          {doc.riskClauses.length > 3 && (
                            <span className="px-2 py-1 rounded-full text-xs bg-gray-100 text-gray-700">
                              +{doc.riskClauses.length - 3} more
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="ml-4 flex flex-col items-end">
                    <div className="text-right mb-2">
                      <div className="flex items-center mb-1">
                        <div className="w-20 bg-gray-200 rounded-full h-2 mr-2">
                          <div 
                            className={`h-2 rounded-full ${
                              doc.riskScore > 75 ? 'bg-red-500' :
                              doc.riskScore > 40 ? 'bg-yellow-500' : 'bg-green-500'
                            }`}
                            style={{ width: `${doc.riskScore}%` }}
                          ></div>
                        </div>
                        <span className="text-sm font-bold text-gray-800">{doc.riskScore}/100</span>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${getRiskColor(doc.riskScore)}`}>
                        {getRiskLevel(doc.riskScore).toUpperCase()} RISK
                      </span>
                    </div>
                  </div>
                </div>
                
                <div className="flex justify-between items-center pt-4 border-t border-gray-100">
                  <div className="flex space-x-4 text-sm text-gray-500">
                    <span className="flex items-center">
                      <i className="fas fa-exclamation-triangle mr-1"></i>
                      {doc.riskClauses?.length || 0} risk clauses
                    </span>
                    <span className="flex items-center">
                      <i className="fas fa-comments mr-1"></i>
                      {doc.chatHistory?.length || 1} messages
                    </span>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => navigate(`/chat/${doc.id}`)}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm flex items-center"
                    >
                      <i className="fas fa-comments mr-2"></i>
                      Chat
                    </button>
                    <button
                      onClick={() => navigate(`/chat/${doc.id}`)}
                      className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors text-sm flex items-center"
                    >
                      <i className="fas fa-eye mr-2"></i>
                      View Details
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default DocumentsPage;
